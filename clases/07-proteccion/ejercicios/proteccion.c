/*
 * proteccion.c — Clase 07, Sistemas de Computación (FCEFyN · UNC)
 *
 * Mira el mecanismo de protección del procesador desde un programa de usuario:
 *   ./proteccion nivel          CPL, RPL de los selectores e IOPL
 *   ./proteccion instrucciones  intenta instrucciones privilegiadas y protegidas
 *   ./proteccion puertas        INT n contra puertas de la IDT con DPL 3 y DPL 0
 *   ./proteccion paginas        escribe en una página de solo lectura y lee el núcleo
 *   sudo ./proteccion puertos   IN sin permiso y con ioperm() (mapa de bits de E/S)
 *
 * Compilar:  gcc -O0 -g -o proteccion proteccion.c
 * Solo para x86-64 con Linux. Cada intento que falla se atrapa con un manejador
 * de SIGSEGV, que muestra el número de excepción y el código de error que dejó
 * el procesador.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <setjmp.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/io.h>
#include <sys/mman.h>
#include <ucontext.h>
#include <unistd.h>

static sigjmp_buf salto;
static volatile long trapno, errcode, senal;

static void manejador(int sig, siginfo_t *si, void *ctx)
{
    ucontext_t *uc = ctx;
    (void)si;
    senal = sig;
    trapno = uc->uc_mcontext.gregs[REG_TRAPNO];
    errcode = uc->uc_mcontext.gregs[REG_ERR];
    siglongjmp(salto, 1);
}

static const char *nombre_exc(long n)
{
    switch (n) {
    case 3:  return "#BP";
    case 6:  return "#UD";
    case 13: return "#GP";
    case 14: return "#PF";
    default: return "otra";
    }
}

/* Ejecuta f() y cuenta qué pasó */
static void probar(const char *desc, void (*f)(void))
{
    /* Rellena con espacios contando caracteres, no bytes (por las tildes) */
    int n = 0;
    for (const char *c = desc; *c; c++) n += ((*c & 0xC0) != 0x80);
    printf("  %s%*s ", desc, n < 36 ? 36 - n : 0, "");
    fflush(stdout);
    senal = 0;
    if (sigsetjmp(salto, 1) == 0) {
        f();
        printf("se ejecutó\n");
    } else {
        printf("%s → excepción %ld (%s), código de error %#lx\n",
               senal == SIGSEGV ? "SIGSEGV" : senal == SIGTRAP ? "SIGTRAP" :
               senal == SIGILL ? "SIGILL" : "señal",
               trapno, nombre_exc(trapno), errcode);
    }
}

/* ---------- nivel ---------- */
static void nivel(void)
{
    uint16_t cs, ss, ds;
    uint64_t fl;
    __asm__ volatile("mov %%cs, %0" : "=r"(cs));
    __asm__ volatile("mov %%ss, %0" : "=r"(ss));
    __asm__ volatile("mov %%ds, %0" : "=r"(ds));
    __asm__ volatile("pushfq; pop %0" : "=r"(fl));
    printf("CS = %#06x  índice %2u  TI %u  RPL %u  → CPL = %u\n", cs, cs >> 3, (cs >> 2) & 1, cs & 3, cs & 3);
    printf("SS = %#06x  índice %2u  TI %u  RPL %u  (siempre igual al CPL)\n", ss, ss >> 3, (ss >> 2) & 1, ss & 3);
    printf("DS = %#06x  (selector nulo: en 64 bits no se usa)\n", ds);
    printf("EFLAGS = %#010lx  IOPL (bits 13-12) = %lu  IF (bit 9) = %lu\n",
           (unsigned long)fl, (unsigned long)(fl >> 12) & 3, (unsigned long)(fl >> 9) & 1);
}

/* ---------- instrucciones ---------- */
static void i_cli(void)   { __asm__ volatile("cli"); }
static void i_hlt(void)   { __asm__ volatile("hlt"); }
static void i_cr0(void)   { uint64_t x; __asm__ volatile("mov %%cr0, %0" : "=r"(x)); }
static void i_cr3(void)   { uint64_t x; __asm__ volatile("mov %%cr3, %0" : "=r"(x)); }
static void i_lgdt(void)  { static struct { uint16_t l; uint64_t b; } __attribute__((packed)) g; __asm__ volatile("lgdt %0" :: "m"(g)); }
static void i_wrmsr(void) { __asm__ volatile("wrmsr" :: "c"(0x10), "a"(0), "d"(0)); }
static void i_in(void)    { uint8_t v; __asm__ volatile("inb $0x80, %0" : "=a"(v)); }
static void i_popf(void)
{
    /* Intenta poner IOPL = 3 y borrar IF: con CPL 3 se ignora en silencio */
    uint64_t antes, despues;
    __asm__ volatile("pushfq; pop %0" : "=r"(antes));
    uint64_t nuevo = (antes | (3UL << 12)) & ~(1UL << 9);
    __asm__ volatile("push %0; popfq" :: "r"(nuevo) : "cc");
    __asm__ volatile("pushfq; pop %0" : "=r"(despues));
    printf("IOPL %lu→%lu, IF %lu→%lu ... ", (antes >> 12) & 3, (despues >> 12) & 3,
           (antes >> 9) & 1, (despues >> 9) & 1);
}
static uint8_t gdtr[10];
static void i_sgdt(void)
{
    __asm__ volatile("sgdt %0" : "=m"(gdtr));
    uint64_t base; uint16_t lim;
    memcpy(&lim, gdtr, 2); memcpy(&base, gdtr + 2, 8);
    printf("GDTR base %#lx límite %#x ... ", (unsigned long)base, lim);
}

static void instrucciones(void)
{
    puts("Privilegiadas (exigen CPL = 0):");
    probar("CLI (con IOPL = 0 es protegida)", i_cli);
    probar("HLT", i_hlt);
    probar("MOV RAX, CR0", i_cr0);
    probar("MOV RAX, CR3", i_cr3);
    probar("LGDT", i_lgdt);
    probar("WRMSR", i_wrmsr);
    puts("Protegidas por IOPL (CPL <= IOPL):");
    probar("IN AL, 80h", i_in);
    puts("No privilegiadas, pero sensibles:");
    probar("POPF con IOPL = 3 e IF = 0", i_popf);
    probar("SGDT (lee el GDTR)", i_sgdt);
}

/* ---------- puertas ---------- */
static void p_int3(void)  { __asm__ volatile("int3"); }
static void p_int80(void) { long r; __asm__ volatile("int $0x80" : "=a"(r) : "a"(20L) : "rcx", "r11", "memory"); printf("getpid() = %ld ... ", r); }
static void p_int0e(void) { __asm__ volatile("int $0x0e"); }
static void p_int20(void) { __asm__ volatile("int $0x20"); }

static void puertas(void)
{
    printf("Mi PID es %d\n", getpid());
    probar("INT 3    (puerta con DPL 3)", p_int3);
    probar("INT 80h  (puerta con DPL 3)", p_int80);
    probar("INT 0Eh  (puerta con DPL 0)", p_int0e);
    probar("INT 20h  (puerta con DPL 0)", p_int20);
    puts("Código de error de #GP en un INT: índice de la IDT × 8 + 2 (bit IDT = 1).");
}

/* ---------- páginas ---------- */
static char *pag;
static void w_ro(void)    { pag[0] = 1; }
static void r_ro(void)    { volatile char c = pag[0]; (void)c; }
static void r_kern(void)  { volatile char c = *(volatile char *)0xffffffff81000000UL; (void)c; }
static void w_null(void)  { *(volatile char *)0 = 1; }

static void paginas(void)
{
    pag = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    pag[0] = 7;
    mprotect(pag, 4096, PROT_READ);
    printf("Página en %p, ahora de solo lectura (R/W = 0)\n", (void *)pag);
    probar("Leer la página", r_ro);
    probar("Escribir la página", w_ro);
    probar("Escribir en la dirección 0", w_null);
    probar("Leer el núcleo (ffffffff81000000)", r_kern);
    puts("Código de error de #PF: bit 0 P (1 = protección, 0 = no presente),");
    puts("bit 1 W/R (1 = escritura), bit 2 U/S (1 = desde usuario).");
}

/* ---------- puertos ---------- */
static void puertos(void)
{
    probar("IN AL, 80h sin permiso", i_in);
    if (ioperm(0x80, 1, 1) != 0) {
        printf("  ioperm: %s (¿falta sudo, o el núcleo no tiene ioperm?)\n", strerror(errno));
        return;
    }
    puts("  ioperm(0x80, 1, 1): el núcleo habilita el puerto 80h en el mapa de bits de E/S");
    probar("IN AL, 80h con permiso", i_in);
    probar("CLI (el mapa de bits no la habilita)", i_cli);
}

int main(int argc, char **argv)
{
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_sigaction = manejador;
    sa.sa_flags = SA_SIGINFO | SA_NODEFER;
    sigaction(SIGSEGV, &sa, NULL);
    sigaction(SIGTRAP, &sa, NULL);
    sigaction(SIGILL, &sa, NULL);
    sigaction(SIGBUS, &sa, NULL);

    const char *m = argc > 1 ? argv[1] : "nivel";
    if (!strcmp(m, "nivel")) nivel();
    else if (!strcmp(m, "instrucciones")) instrucciones();
    else if (!strcmp(m, "puertas")) puertas();
    else if (!strcmp(m, "paginas")) paginas();
    else if (!strcmp(m, "puertos")) puertos();
    else {
        fprintf(stderr, "uso: %s [nivel|instrucciones|puertas|paginas|puertos]\n", argv[0]);
        return 1;
    }
    return 0;
}
