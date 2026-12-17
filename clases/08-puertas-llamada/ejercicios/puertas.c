/*
 * puertas.c - Clase 08 de Sistemas de Computación (FCEFyN, UNC)
 *
 * Transferencias de control lejanas, descriptores de la LDT, alias,
 * ARPL y una pila con expansión hacia abajo que crece a demanda,
 * todo desde un programa de usuario en Linux x86-64.
 *
 * El truco: Linux tiene en la GDT un segmento de código de 32 bits con
 * DPL 3 (selector 0x23) para los programas de 32 bits. Un CALL lejano
 * desde nuestro código de 64 bits (CS = 0x33) a ese selector es una
 * transferencia INTRANIVEL: los dos segmentos tienen DPL 3. Una vez en
 * modo de compatibilidad (32 bits), la segmentación vuelve a controlar
 * base, límite y tipo, y podemos ver en acción lo que dice la teoría.
 *
 * Compilar (-no-pie: el código y los datos tienen que quedar debajo de 4 GB,
 * porque el código de 32 bits solo ve los primeros 4 GB):
 *   gcc -O0 -no-pie -o puertas puertas.c
 *
 * Uso:
 *   ./puertas lejano    CALL lejano intranivel y qué queda en la pila
 *   ./puertas directo   CALL lejano a selectores prohibidos: #GP(selector)
 *   ./puertas ldt       la LDT del proceso: qué deja crear Linux
 *   ./puertas alias     dos descriptores para la misma memoria
 *   ./puertas arpl      ARPL sobre el CS de retorno, como en la teoría
 *   ./puertas troya     el núcleo valida los punteros que le pasamos
 *   ./puertas pila      una pila expand-down que crece a demanda con #SS
 *
 * Requisitos: núcleo con soporte de 32 bits (CONFIG_IA32_EMULATION, que no
 * esté apagado con ia32_emulation=false) y con modify_ldt
 * (CONFIG_MODIFY_LDT_SYSCALL). Ubuntu, Debian y Fedora los traen.
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <errno.h>
#include <signal.h>
#include <setjmp.h>
#include <unistd.h>
#include <fcntl.h>
#include <ucontext.h>
#include <sys/mman.h>
#include <sys/syscall.h>
#include <asm/ldt.h>

/* ---------- Variables que comparten el código de 64 y de 32 bits ---------- */
struct __attribute__((packed)) farptr { uint32_t off; uint16_t sel; };
struct farptr destino;                 /* operando m16:32 del CALL lejano    */
uint64_t rsp_guardado;                 /* la pila de 64 bits mientras tanto   */
uint32_t eax_ret;                      /* lo que devuelve el código de 32 bits */
uint32_t v_cs, v_eip_ret, v_cs_ret;    /* lo que ve el código de 32 bits      */
uint32_t v_sel, v_off, v_val;          /* parámetros para los accesos con GS  */
uint32_t v_flags;
uint32_t v_esp, v_esp_ini, v_pushes;   /* para la pila expand-down            */
uint8_t pila32[16384] __attribute__((aligned(16)));   /* pila debajo de 4 GB  */
uint8_t pila_ed[65536] __attribute__((aligned(4096))); /* pila expand-down    */

/* Rutinas en ensamblador: un "trampolín" de 64 bits y varias de 32 bits */
extern char tramp[], s_info[], s_arpl[], s_escribir[], s_leer[], s_push[];
void tramp_call(void);

__asm__(
".text\n"
/* tramp_call: cambia a una pila debajo de 4 GB y hace CALL lejano a destino */
".globl tramp_call\n"
"tramp_call:\n"
"  push %rbx\n  push %rbp\n  push %r12\n  push %r13\n  push %r14\n  push %r15\n"
"  mov  %rsp, rsp_guardado(%rip)\n"
"  lea  pila32+16384(%rip), %rsp\n"
"  lcall *destino(%rip)\n"            /* apila CS (0x33) y EIP de 32 bits      */
"  mov  %eax, eax_ret(%rip)\n"
"  mov  rsp_guardado(%rip), %rsp\n"
"  pop %r15\n  pop %r14\n  pop %r13\n  pop %r12\n  pop %rbp\n  pop %rbx\n"
"  ret\n"

".code32\n"
/* s_info: anota su propio CS y lo que el CALL lejano dejó en la pila */
".globl s_info\n"
"s_info:\n"
"  mov  $0x2b, %ax\n  mov %ax, %ds\n  mov %ax, %es\n"
"  mov  %cs, %eax\n  mov %eax, v_cs\n"
"  mov  (%esp), %eax\n  mov %eax, v_eip_ret\n"   /* [ESP]   = EIP de retorno */
"  mov  4(%esp), %eax\n mov %eax, v_cs_ret\n"    /* [ESP+4] = CS de retorno  */
"  lret\n"

/* s_arpl: como PROCED_A de la teoría: ARPL param, CS_de_retorno */
".globl s_arpl\n"
"s_arpl:\n"
"  mov  $0x2b, %ax\n  mov %ax, %ds\n"
"  mov  v_sel, %eax\n"
"  mov  4(%esp), %edx\n"                         /* el CS de quien llamó     */
"  arpl %dx, %ax\n"
"  pushf\n  pop %ecx\n  mov %ecx, v_flags\n"
"  mov  %eax, v_val\n"
"  lret\n"

/* s_escribir: GS = v_sel; [GS:v_off] = v_val */
".globl s_escribir\n"
"s_escribir:\n"
"  mov  $0x2b, %ax\n  mov %ax, %ds\n"
"  mov  v_sel, %eax\n  mov %ax, %gs\n"
"  mov  v_off, %ecx\n  mov v_val, %edx\n"
"  mov  %edx, %gs:(%ecx)\n"
"  xor  %eax, %eax\n  mov %ax, %gs\n"
"  lret\n"

/* s_leer: v_val = [GS:v_off] con GS = v_sel */
".globl s_leer\n"
"s_leer:\n"
"  mov  $0x2b, %ax\n  mov %ax, %ds\n"
"  mov  v_sel, %eax\n  mov %ax, %gs\n"
"  mov  v_off, %ecx\n"
"  mov  %gs:(%ecx), %edx\n  mov %edx, v_val\n"
"  xor  %eax, %eax\n  mov %ax, %gs\n"
"  lret\n"

/* s_push: cambia SS a la pila expand-down y apila v_pushes palabras */
".globl s_push\n"
"s_push:\n"
"  mov  $0x2b, %ax\n  mov %ax, %ds\n"
"  mov  %esp, %ebx\n"                 /* guarda la pila de 32 bits normal      */
"  mov  v_sel, %eax\n  mov v_esp_ini, %esi\n"
"  mov  %ax, %ss\n  mov %esi, %esp\n" /* MOV SS: la siguiente instrucción no se interrumpe */
"  mov  v_pushes, %ecx\n"
"1: push %ecx\n  loop 1b\n"
"  mov  %esp, v_esp\n"
"  mov  $0x2b, %ax\n  mov %ax, %ss\n  mov %ebx, %esp\n"
"  lret\n"
".code64\n");

/* ---------- Señales: anotar la excepción y volver ---------- */
static sigjmp_buf salto;
static volatile int sig_n, trap_n;
static volatile long err_n;

static void atrapar(int sig, siginfo_t *si, void *ctx)
{
    ucontext_t *uc = ctx;
    (void)si;
    sig_n = sig;
    trap_n = uc->uc_mcontext.gregs[REG_TRAPNO];
    err_n = uc->uc_mcontext.gregs[REG_ERR];
    siglongjmp(salto, 1);
}

static void instalar(void (*h)(int, siginfo_t *, void *))
{
    static char alt[65536];
    stack_t ss = { .ss_sp = alt, .ss_size = sizeof alt };
    sigaltstack(&ss, NULL);            /* la pila de 32 bits es chica o rara   */
    struct sigaction sa = { 0 };
    sa.sa_sigaction = h;
    sa.sa_flags = SA_SIGINFO | SA_ONSTACK | SA_NODEFER;
    sigaction(SIGSEGV, &sa, NULL);
    sigaction(SIGBUS, &sa, NULL);
    sigaction(SIGILL, &sa, NULL);
}

static const char *nombre_exc(int t)
{
    switch (t) {
    case 6:  return "#UD";
    case 10: return "#TS";
    case 11: return "#NP";
    case 12: return "#SS";
    case 13: return "#GP";
    case 14: return "#PF";
    default: return "?";
    }
}

/* printf("%-44s") cuenta bytes, no letras: con tildes se desalinea */
static void col(const char *t, int ancho)
{
    int n = 0;
    for (const char *c = t; *c; c++) if ((*c & 0xC0) != 0x80) n++;
    printf("  %s", t);
    for (; n < ancho; n++) putchar(' ');
    putchar(' ');
}

/* Llama a la rutina de 32 bits 'rutina' a través del selector 'sel'.
   Devuelve 0 si volvió bien; si hubo excepción, la imprime y devuelve -1. */
static int llamar(uint16_t sel, void *rutina, const char *texto)
{
    destino.sel = sel;
    destino.off = (uint32_t)(uintptr_t)rutina;
    sig_n = 0;
    if (sigsetjmp(salto, 1) == 0) {
        tramp_call();
        return 0;
    }
    col(texto, 44);
    printf("%s → excepción %d (%s), código de error 0x%lx\n",
           sig_n == SIGSEGV ? "SIGSEGV" : sig_n == SIGBUS ? "SIGBUS" : "SIGILL",
           trap_n, nombre_exc(trap_n), err_n);
    return -1;
}

static void selector(const char *n, uint32_t s)
{
    printf("%s = 0x%04x  índice %2u  TI %u (%s)  RPL %u\n", n, s, s >> 3,
           (s >> 2) & 1, (s & 4) ? "LDT" : "GDT", s & 3);
}

/* ---------- La LDT del proceso ---------- */
static int ldt_poner(int n, uint32_t base, uint32_t limite, int contenido,
                     int solo_lectura, int en_paginas)
{
    struct user_desc d = { 0 };
    d.entry_number = n;
    d.base_addr = base;
    d.limit = limite;
    d.seg_32bit = 1;
    d.contents = contenido;          /* 0 datos, 1 datos expand-down, 2 código */
    d.read_exec_only = solo_lectura; /* datos: sin W; código: sin R            */
    d.limit_in_pages = en_paginas;
    d.useable = 1;
    int r = (int)syscall(SYS_modify_ldt, 1, &d, sizeof d); /* devuelve un int */
    if (r < 0) { errno = -r; return -1; }
    return 0;
}

#define SEL_LDT(n) ((uint16_t)(((n) << 3) | 4 | 3))

static void ver_descriptor(int n)
{
    uint64_t ldt[16] = { 0 };
    long r = syscall(SYS_modify_ldt, 0, ldt, sizeof ldt);
    if (r < 0 || (long)(n * 8) >= r) { printf("  (no se pudo leer la LDT)\n"); return; }
    uint64_t d = ldt[n];
    uint32_t base = ((d >> 16) & 0xFFFFFF) | ((d >> 32) & 0xFF000000);
    uint32_t lim = (d & 0xFFFF) | ((d >> 32) & 0xF0000);
    unsigned acc = (d >> 40) & 0xFF;
    printf("  LDT[%d] = %016llx\n", n, (unsigned long long)d);
    printf("    base 0x%08x  límite 0x%05x  G %u  D/B %u  P %u  DPL %u  S %u  TIPO %x",
           base, lim, (unsigned)(d >> 55) & 1, (unsigned)(d >> 54) & 1,
           acc >> 7, (acc >> 5) & 3, (acc >> 4) & 1, acc & 0xF);
    unsigned t = acc & 0xF;
    if (t & 8) printf(" (código%s%s)\n", (t & 4) ? ", ajustable" : "", (t & 2) ? ", legible" : ", solo ejecución");
    else printf(" (datos%s%s)\n", (t & 4) ? ", expand-down" : "", (t & 2) ? ", R/W" : ", solo lectura");
}

/* ======================================================================= */

static void modo_lejano(void)
{
    uint16_t cs, ss;
    __asm__ volatile("mov %%cs, %0" : "=r"(cs));
    __asm__ volatile("mov %%ss, %0" : "=r"(ss));
    printf("Antes del CALL lejano (64 bits):\n");
    selector("  CS", cs);
    selector("  SS", ss);

    if (llamar(0x23, s_info, "CALL 0023:s_info")) return;
    printf("\nCALL 0023:%08x → dentro de la rutina de 32 bits:\n", destino.off);
    selector("  CS", v_cs);
    printf("  En la pila quedó la dirección de retorno:\n");
    printf("    [ESP]   EIP de retorno = 0x%08x\n", v_eip_ret);
    printf("    [ESP+4] CS de retorno  = 0x%04x   (RPL %u = CPL de quien llamó)\n",
           v_cs_ret & 0xFFFF, v_cs_ret & 3);
    uint16_t cs2;
    __asm__ volatile("mov %%cs, %0" : "=r"(cs2));
    printf("  RET lejano: de vuelta en 64 bits, CS = 0x%04x\n", cs2);

    if (llamar(0x20, s_info, "CALL 0020:s_info")) return;
    printf("\nCALL 0020:%08x (mismo segmento, pero con RPL 0 en el selector):\n", destino.off);
    selector("  CS", v_cs);
    printf("  El RPL 0 no dio privilegio: el procesador puso en CS el CPL (3).\n");
}

static void modo_directo(void)
{
    printf("CALL lejano directo (sin puerta) a distintos selectores, desde CPL 3:\n");
    struct { uint16_t sel; const char *txt; } c[] = {
        { 0x0010, "0x0010 código del núcleo, DPL 0" },
        { 0x0008, "0x0008 código del núcleo de 32 bits, DPL 0" },
        { 0x002b, "0x002b datos de usuario (no es código)" },
        { 0x0040, "0x0040 descriptor del TSS" },
        { 0x0000, "0x0000 selector nulo" },
        { 0x00f8, "0x00f8 más allá del límite de la GDT" },
    };
    for (unsigned i = 0; i < sizeof c / sizeof c[0]; i++)
        if (llamar(c[i].sel, s_info, c[i].txt) == 0)
            { col(c[i].txt, 44); printf("se ejecutó (CS = 0x%04x)\n", v_cs); }
}

static void modo_ldt(void)
{
    printf("1) Creo en la LDT un segmento de datos de 4 KB, con modify_ldt():\n");
    if (ldt_poner(1, 0x1000, 0xFFF, 0, 0, 0) != 0) { perror("  modify_ldt"); return; }
    ver_descriptor(1);
    printf("  Selector para usarlo: 0x%04x (índice 1, TI = 1, RPL 3)\n\n", SEL_LDT(1));

    printf("2) ¿Y una puerta de llamada? struct user_desc no tiene campo TIPO ni DPL:\n");
    printf("   Linux solo deja crear segmentos de código o datos (S = 1) con DPL 3.\n");
    printf("   Probemos lo más parecido: un segmento de código con DPL 3 y ajustable.\n");
    struct user_desc d = { 0 };
    d.entry_number = 2; d.base_addr = 0; d.limit = 0xFFFFF; d.seg_32bit = 1;
    d.contents = 3;   /* MODIFY_LDT_CONTENTS_CODE | ajustable (C = 1) */
    d.limit_in_pages = 1; d.useable = 1;
    int r = (int)syscall(SYS_modify_ldt, 1, &d, sizeof d);
    printf("   modify_ldt(código ajustable) = %d%s%s\n\n", r,
           r < 0 ? ", " : "", r < 0 ? strerror(-r) : "");

    printf("3) CALL lejano a un segmento de datos de la LDT:\n");
    if (llamar(SEL_LDT(1), s_info, "CALL 000f:s_info") == 0)
        printf("   se ejecutó (no debería)\n");
}

static void modo_alias(void)
{
    /* Una página debajo de 4 GB, ejecutable, para el código y sus alias */
    uint8_t *p = mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC,
                      MAP_PRIVATE | MAP_ANONYMOUS | MAP_32BIT, -1, 0);
    if (p == MAP_FAILED) { perror("mmap"); return; }
    uint32_t b = (uint32_t)(uintptr_t)p;
    printf("Una página en 0x%08x y tres descriptores en la LDT para la misma memoria:\n", b);
    if (ldt_poner(1, b, 0xFFF, 0, 0, 0) || ldt_poner(2, b, 0xFFF, 0, 1, 0) ||
        ldt_poner(3, b, 0xFFF, 2, 1, 0)) { perror("  modify_ldt"); return; }
    printf("  0x%04x datos R/W", SEL_LDT(1)); ver_descriptor(1);
    printf("  0x%04x datos solo lectura", SEL_LDT(2)); ver_descriptor(2);
    printf("  0x%04x código solo ejecución", SEL_LDT(3)); ver_descriptor(3);

    /* 8C C8 = MOV EAX, CS ; CB = RET lejano */
    uint8_t cod[4] = { 0x8C, 0xC8, 0xCB, 0x90 };
    uint32_t w; memcpy(&w, cod, 4);
    printf("\nEl \"SO\" escribe 3 bytes de código (MOV EAX, CS; RET lejano) por el alias de datos:\n");
    v_sel = SEL_LDT(1); v_off = 0; v_val = w;
    if (llamar(0x23, s_escribir, "MOV [GS:0], ... con GS = alias R/W") == 0)
        { col("MOV [GS:0], ... con GS = alias R/W", 44); printf("se ejecutó\n"); }

    printf("La \"aplicación\" lo ejecuta por el descriptor de código:\n");
    if (llamar(SEL_LDT(3), (void *)0, "CALL 001f:00000000") == 0)
        { col("CALL 001f:00000000", 44); printf("se ejecutó, devolvió CS = 0x%04x\n", eax_ret & 0xFFFF); }

    printf("\nLos otros accesos, uno por uno:\n");
    v_sel = SEL_LDT(2); v_off = 0;
    if (llamar(0x23, s_leer, "leer con GS = alias solo lectura") == 0)
        { col("leer con GS = alias solo lectura", 44); printf("se ejecutó, leyó 0x%08x\n", v_val); }
    v_sel = SEL_LDT(2); v_off = 0; v_val = 0;
    if (llamar(0x23, s_escribir, "escribir con GS = alias solo lectura") == 0)
        { col("escribir con GS = alias solo lectura", 44); printf("se ejecutó (no debería)\n"); }
    v_sel = SEL_LDT(3); v_off = 0;
    if (llamar(0x23, s_leer, "cargar GS con el código (no legible)") == 0)
        { col("cargar GS con el código (no legible)", 44); printf("se ejecutó (no debería)\n"); }
    v_sel = SEL_LDT(1); v_off = 0x1000; v_val = 0;
    if (llamar(0x23, s_escribir, "escribir en GS:1000h (límite FFFh)") == 0)
        { col("escribir en GS:1000h (límite FFFh)", 44); printf("se ejecutó (no debería)\n"); }
}

static void modo_arpl(void)
{
    printf("PROCED_A recibe un selector como parámetro y le aplica\n");
    printf("ARPL param, CS_de_retorno (el CS que dejó el CALL lejano en [ESP+4]).\n\n");
    uint16_t prueba[] = { 0x0018, 0x0010, 0x002b, 0x0029 };
    const char *txt[] = { "datos del núcleo con RPL 0", "código del núcleo con RPL 0",
                          "datos de usuario con RPL 3", "datos de usuario con RPL 1" };
    col("parámetro", 28); printf("antes    después  ZF\n");
    for (int i = 0; i < 4; i++) {
        v_sel = prueba[i];
        if (llamar(0x23, s_arpl, "ARPL")) return;
        col(txt[i], 28);
        printf("0x%04x   0x%04x   %u%s\n", prueba[i], v_val & 0xFFFF,
               (v_flags >> 6) & 1, ((v_flags >> 6) & 1) ? "  ← se subió el RPL a 3" : "");
    }
    printf("\n(El CS de retorno fue 0x0033: RPL 3. En 64 bits no existe ARPL:\n");
    printf(" el código 63h se reutilizó para MOVSXD. Por eso esto corre en 32 bits.)\n");
}

static void modo_troya(void)
{
    char buf[32] = "  hola, núcleo\n";
    void *nucleo = (void *)0xffffffff81000000UL;   /* dirección típica del núcleo */
    char *ro = mmap(NULL, 4096, PROT_READ, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    int fd = open("/dev/zero", O_RDONLY);
    long r;

    printf("Le pedimos al núcleo (CPL 0) que use punteros que le pasamos (CPL 3):\n\n");
    r = write(1, buf, strlen(buf));
    printf("  write(1, buffer propio, %zu) = %ld\n", strlen(buf), r);
    errno = 0; r = write(1, nucleo, 16);
    printf("  write(1, 0x%lx, 16) = %ld  %s\n", (unsigned long)nucleo, r, r < 0 ? strerror(errno) : "");
    errno = 0; r = read(fd, ro, 16);
    printf("  read(/dev/zero, página solo lectura, 16) = %ld  %s\n", r, r < 0 ? strerror(errno) : "");
    char *volatile malo = (char *)8;               /* volatile: que gcc no avise */
    errno = 0; r = read(fd, malo, 16);
    printf("  read(/dev/zero, dirección 8, 16)          = %ld  %s\n", r, r < 0 ? strerror(errno) : "");
    printf("\nCon CPL 0 el núcleo tiene acceso a su propia memoria, pero no lo usa en nombre\n");
    printf("de la aplicación: revisa cada puntero que recibe y devuelve EFAULT (Bad address).\n");
}

/* Para la pila: el manejador baja el límite (agranda la pila) y reintenta */
static volatile int ampliaciones;
static uint32_t limite_pila, base_pila;

static void agrandar(int sig, siginfo_t *si, void *ctx)
{
    ucontext_t *uc = ctx;
    (void)si;
    int t = uc->uc_mcontext.gregs[REG_TRAPNO];
    if (sig != SIGBUS || t != 12 || ampliaciones >= 64) {
        sig_n = sig; trap_n = t; err_n = uc->uc_mcontext.gregs[REG_ERR];
        siglongjmp(salto, 1);
    }
    uint32_t viejo = limite_pila;
    limite_pila -= 1024;                       /* 1 KB más de pila */
    ldt_poner(1, base_pila, limite_pila, 1, 0, 0);
    ampliaciones++;
    printf("  #SS con ESP = 0x%08x → el SO baja el límite de 0x%08x a 0x%08x\n",
           (uint32_t)uc->uc_mcontext.gregs[REG_RSP], viejo, limite_pila);
    /* al volver, el procesador reintenta el PUSH */
}

static void modo_pila(void)
{
    base_pila = (uint32_t)(uintptr_t)pila_ed;
    uint32_t tope = sizeof pila_ed;            /* desplazamiento 0x10000        */
    limite_pila = tope - 1024 - 1;             /* válido: límite+1 .. 0xFFFFFFFF */
    if (ldt_poner(1, base_pila, limite_pila, 1, 0, 0)) { perror("modify_ldt"); return; }
    printf("Segmento de pila expand-down en la LDT (selector 0x%04x, B = 1):\n", SEL_LDT(1));
    ver_descriptor(1);
    printf("  Desplazamientos válidos: 0x%08x a 0xffffffff (la memoria reservada llega a 0x%08x)\n\n",
           limite_pila + 1, tope);

    instalar(agrandar);
    v_sel = SEL_LDT(1); v_esp_ini = tope; v_pushes = 1024;   /* 4 KB de PUSH */
    printf("Cargo SS con ese selector, ESP = 0x%08x, y apilo 1024 dobles palabras (4 KB):\n", tope);
    if (llamar(0x23, s_push, "PUSH") == 0)
        printf("\n  Terminó: ESP = 0x%08x, %d ampliaciones; el límite quedó en 0x%08x.\n"
               "  La base no se movió, así que ninguna dirección guardada en la pila cambió.\n",
               v_esp, ampliaciones, limite_pila);
}

int main(int argc, char **argv)
{
    const char *m = argc > 1 ? argv[1] : "";
    setvbuf(stdout, NULL, _IONBF, 0);
    instalar(atrapar);
    if (!strcmp(m, "lejano")) modo_lejano();
    else if (!strcmp(m, "directo")) modo_directo();
    else if (!strcmp(m, "ldt")) modo_ldt();
    else if (!strcmp(m, "alias")) modo_alias();
    else if (!strcmp(m, "arpl")) modo_arpl();
    else if (!strcmp(m, "troya")) modo_troya();
    else if (!strcmp(m, "pila")) modo_pila();
    else {
        fprintf(stderr, "uso: %s lejano|directo|ldt|alias|arpl|troya|pila\n", argv[0]);
        return 1;
    }
    return 0;
}
