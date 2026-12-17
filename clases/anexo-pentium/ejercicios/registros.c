// registros.c - Anexo: el modelo del Pentium para el programador de sistemas,
// visto desde un programa de usuario en Linux (x86-64)
//
//   gcc -O2 -o registros registros.c
//   ./registros eflags        # qué bits de EFLAGS puede cambiar un programa (CPL 3)
//   ./registros alineacion    # AC = 1 y CR0.AM = 1: la excepción #AC
//   ./registros privilegiadas # MOV a CRn y DRn, RDMSR, RDTSC, RDPMC, SGDT, SMSW...
//   ./registros depuracion    # DR0 a DR3, DR6 y DR7 con ptrace: puntos de ruptura de hardware
//
// Nada necesita sudo. Linux convierte las excepciones en señales y deja en el
// contexto de la señal el vector (trapno) y el RIP que apiló el procesador.
#define _GNU_SOURCE
#include <setjmp.h>
#include <signal.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <ucontext.h>
#include <sys/ptrace.h>
#include <sys/user.h>
#include <sys/wait.h>
#include <cpuid.h>

// ------------------------------------------------------------ señales
static sigjmp_buf salto;
static volatile long s_trapno, s_sig;
static volatile uintptr_t s_rip;

static void manejador(int sig, siginfo_t *si, void *ctx) {
    // Linux no apaga AC al entrar al manejador: si la señal vino de una #AC,
    // seguimos con AC = 1 y cualquier acceso desalineado (en printf, por
    // ejemplo) daría otra #AC. Lo apagamos antes de hacer nada.
    __asm__ volatile("pushfq; andl $~0x40000, (%%rsp); popfq" : : : "cc", "memory");
    greg_t *r = ((ucontext_t *)ctx)->uc_mcontext.gregs;
    (void)si;
    s_sig = sig; s_trapno = r[REG_TRAPNO]; s_rip = r[REG_RIP];
    siglongjmp(salto, 1);
}

static void instalar(void) {
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_sigaction = manejador; sa.sa_flags = SA_SIGINFO | SA_NODEFER;
    sigaction(SIGSEGV, &sa, 0); sigaction(SIGILL, &sa, 0);
    sigaction(SIGBUS, &sa, 0);  sigaction(SIGFPE, &sa, 0);
}

static const char *vector(long v) {
    switch (v) {
    case 6: return "#UD"; case 13: return "#GP"; case 14: return "#PF"; case 17: return "#AC";
    default: return "?";
    }
}

// ------------------------------------------------------------ EFLAGS
static inline uint64_t leer_flags(void) { uint64_t f; __asm__ volatile("pushfq; popq %0" : "=r"(f)); return f; }
static inline void escribir_flags(uint64_t f) { __asm__ volatile("pushq %0; popfq" : : "r"(f) : "cc", "memory"); }

static const struct { int bit; const char *n; } BITS[] = {
    {0,"CF"},{2,"PF"},{4,"AF"},{6,"ZF"},{7,"SF"},{8,"TF"},{9,"IF"},{10,"DF"},{11,"OF"},
    {12,"IOPL"},{14,"NT"},{16,"RF"},{17,"VM"},{18,"AC"},{19,"VIF"},{20,"VIP"},{21,"ID"},
};

static void mostrar_flags(uint64_t f) {
    printf("  EFLAGS = %08lX  ", (unsigned long)f);
    for (unsigned i = 0; i < sizeof BITS / sizeof *BITS; i++) {
        if (BITS[i].bit == 12) printf("IOPL=%lu ", (unsigned long)(f >> 12 & 3));
        else if (f >> BITS[i].bit & 1) printf("%s ", BITS[i].n);
    }
    printf("\n");
}

static void probar_bit(const char *nombre, uint64_t mascara, const char *porque) {
    uint64_t antes = leer_flags();
    escribir_flags(antes ^ mascara);          // POPF con el bit invertido
    uint64_t despues = leer_flags();
    escribir_flags(antes);                    // y lo dejamos como estaba
    int cambio = ((antes ^ despues) & mascara) != 0;
    printf("  %-5s %s  %s\n", nombre, cambio ? "cambió   " : "NO cambió", porque);
}

static void modo_eflags(void) {
    printf("1) El EFLAGS de este programa (CPL 3):\n");
    mostrar_flags(leer_flags());
    printf("   El bit 1 vale siempre 1. IF = 1: las interrupciones están habilitadas.\n\n");
    printf("2) Invertimos cada bit de sistema con POPF y lo leemos de nuevo:\n");
    probar_bit("ID",   1u << 21, "si se puede cambiar, el procesador tiene CPUID");
    probar_bit("AC",   1u << 18, "lo puede cambiar cualquiera; actúa si CR0.AM = 1 y CPL = 3");
    probar_bit("IOPL", 3u << 12, "solo con CPL 0: POPF lo ignora sin avisar");
    probar_bit("IF",   1u << 9,  "solo si CPL <= IOPL: POPF lo ignora sin avisar");
    probar_bit("NT",   1u << 14, "POPF lo cambia, a cualquier nivel");
    probar_bit("VM",   1u << 17, "POPF nunca lo cambia: se entra a V86 con IRET o con una tarea");
    printf("\n3) ¿Y CLI, que pone IF = 0?\n");
    if (!sigsetjmp(salto, 1)) { __asm__ volatile("cli"); printf("  CLI se ejecutó\n"); }
    else printf("  CLI dio la señal %ld: vector %ld %s, porque CPL 3 > IOPL 0\n", s_sig, s_trapno, vector(s_trapno));
    unsigned a, b, c, d;
    __cpuid(0, a, b, c, d);
    char fab[13]; memcpy(fab, &b, 4); memcpy(fab + 4, &d, 4); memcpy(fab + 8, &c, 4); fab[12] = 0;
    __cpuid(1, a, b, c, d);
    printf("\n4) Como ID se puede cambiar, CPUID existe: \"%s\", familia %u, modelo %u.\n",
           fab, ((a >> 8) & 0xF) + ((a >> 20) & 0xFF), ((a >> 4) & 0xF) | ((a >> 12) & 0xF0));
    printf("   CPUID.1:EDX dice qué extensiones de CR4 hay: VME=%u DE=%u PSE=%u TSC=%u MSR=%u PAE=%u MCE=%u PGE=%u\n",
           d & 1, d >> 2 & 1, d >> 3 & 1, d >> 4 & 1, d >> 5 & 1, d >> 6 & 1, d >> 7 & 1, d >> 13 & 1);
}

// ------------------------------------------------------------ alineación
static void modo_alineacion(void) {
    static char buf[16] __attribute__((aligned(16))) = "0123456789ABCDEF";
    volatile uint32_t *mal = (volatile uint32_t *)(buf + 1);   // dirección impar
    printf("1) Leer 4 bytes en una dirección que no es múltiplo de 4 (%p), con AC = 0:\n", (void *)mal);
    printf("  leído 0x%08X: el procesador lo resuelve, solo tarda un poco más\n\n", *mal);
    printf("2) Lo mismo, con AC = 1:\n");
    if (!sigsetjmp(salto, 1)) {
        escribir_flags(leer_flags() | 1u << 18);
        uint32_t v = *mal;
        escribir_flags(leer_flags() & ~(1u << 18));
        printf("  leído 0x%08X sin excepción: CR0.AM está en 0\n", v);
    } else {
        printf("  señal %ld (SIGBUS), vector %ld %s: chequeo de alineación\n", s_sig, s_trapno, vector(s_trapno));
        printf("  Hace falta AC = 1 en EFLAGS, AM = 1 en CR0 y CPL = 3: Linux deja AM = 1.\n");
    }
    printf("\n3) Con AC = 1, una lectura de 4 bytes alineada (%p):\n", (void *)(buf + 4));
    if (!sigsetjmp(salto, 1)) {
        escribir_flags(leer_flags() | 1u << 18);
        uint32_t v = *(volatile uint32_t *)(buf + 4);
        escribir_flags(leer_flags() & ~(1u << 18));
        printf("  leído 0x%08X: sin excepción\n", v);
    } else printf("  señal %ld, vector %ld\n", s_sig, s_trapno);
}

// ------------------------------------------------------------ privilegiadas
#define PROBAR(nombre, asm_) do {                                                     \
    if (!sigsetjmp(salto, 1)) { asm_; printf("  %-26s se ejecutó", nombre); }       \
    else printf("  %-26s vector %2ld %s", nombre, s_trapno, vector(s_trapno));       \
} while (0)

static void modo_privilegiadas(void) {
    uint64_t v = 0; unsigned a = 0, d = 0;
    printf("1) Instrucciones de sistema desde CPL 3:\n");
    PROBAR("MOV RAX, CR0", __asm__ volatile("mov %%cr0, %0" : "=r"(v)));   printf("\n");
    PROBAR("MOV RAX, CR3", __asm__ volatile("mov %%cr3, %0" : "=r"(v)));   printf("\n");
    PROBAR("MOV RAX, DR7", __asm__ volatile("mov %%db7, %0" : "=r"(v)));   printf("\n");
    PROBAR("RDMSR (ECX = 10h, el TSC)", __asm__ volatile("rdmsr" : "=a"(a), "=d"(d) : "c"(0x10))); printf("\n");
    PROBAR("RDPMC (ECX = 0)", __asm__ volatile("rdpmc" : "=a"(a), "=d"(d) : "c"(0)));  printf("\n");
    PROBAR("RDTSC", __asm__ volatile("rdtsc" : "=a"(a), "=d"(d)));
    printf(": EDX:EAX = %lu ciclos (CR4.TSD = 0)\n", (unsigned long)d << 32 | a);
    PROBAR("MOV CR1 (no existe)", __asm__ volatile(".byte 0x0f,0x20,0xc8" : : : "rax")); printf("\n");

    printf("\n2) Las que leen registros de sistema (SGDT, SIDT, SLDT, STR, SMSW):\n");
    struct __attribute__((packed)) { uint16_t lim; uint64_t base; } t = {0, 0};
    uint16_t sel = 0xFFFF;
    __asm__ volatile("sgdt %0" : "=m"(t));  printf("  SGDT  GDTR = base %016lX límite %04X\n", (unsigned long)t.base, t.lim);
    __asm__ volatile("sidt %0" : "=m"(t));  printf("  SIDT  IDTR = base %016lX límite %04X\n", (unsigned long)t.base, t.lim);
    __asm__ volatile("sldt %0" : "=r"(sel)); printf("  SLDT  LDTR = %04X\n", sel);
    __asm__ volatile("str %0"  : "=r"(sel)); printf("  STR   TR   = %04X (índice %u de la GDT, TI = %u, RPL = %u)\n", sel, sel >> 3, sel >> 2 & 1, sel & 3);
    __asm__ volatile("smsw %0" : "=r"(v));
    printf("  SMSW  CR0  = %08lX:", (unsigned long)v);
    const char *n0[] = {"PE","MP","EM","TS","ET","NE"};
    for (int i = 0; i < 6; i++) if (v >> i & 1) printf(" %s", n0[i]);
    if (v >> 16 & 1) printf(" WP");
    if (v >> 18 & 1) printf(" AM");
    if (v >> 31 & 1) printf(" PG");
    printf("\n  Con CR4.UMIP = 1 estas cinco dan #GP en CPL 3. Linux atrapa la #GP y devuelve\n"
           "  valores de mentira (mirá dmesg | grep umip). Sin UMIP, mostrarían los reales.\n");
}

// ------------------------------------------------------------ depuración
static volatile int dato = 0;
static volatile short corto[4];
__attribute__((noinline)) static int objetivo(int x) { return x * 3 + 1; }

static long pokedr(pid_t p, int n, uint64_t v) {
    return ptrace(PTRACE_POKEUSER, p, offsetof(struct user, u_debugreg[n]), (void *)v);
}
static uint64_t peekdr(pid_t p, int n) {
    return ptrace(PTRACE_PEEKUSER, p, offsetof(struct user, u_debugreg[n]), 0);
}

// DR7: Ln en el bit 2n; R/Wn en los bits 16 + 4n; LENn en los bits 18 + 4n
static uint64_t dr7(int n, int rw, int len) { return (1ull << (2 * n)) | ((uint64_t)rw << (16 + 4 * n)) | ((uint64_t)len << (18 + 4 * n)); }

static void modo_depuracion(void) {
    pid_t h = fork();
    if (h == 0) {
        ptrace(PTRACE_TRACEME, 0, 0, 0);
        raise(SIGSTOP);
        dato = 5;                  // escritura: punto de ruptura de datos (DR0)
        int y = objetivo(4);       // ejecución: punto de ruptura de instrucción (DR1)
        int z = corto[1];          // lectura: punto de lectura/escritura (DR2)
        corto[2] = 7;              // escritura en la palabra vecina: no dispara
        _exit(y + z);
    }
    int st; waitpid(h, &st, 0);
    printf("1) Programamos los registros de depuración del proceso hijo:\n");
    uint64_t d7 = dr7(0, 1, 3) | dr7(1, 0, 0) | dr7(2, 3, 1);
    printf("  DR0 = %p  &dato      R/W0 = 01 (escritura)    LEN0 = 11 (4 bytes)\n", (void *)&dato);
    printf("  DR1 = %p  objetivo() R/W1 = 00 (ejecución)    LEN1 = 00 (1 byte)\n", (void *)objetivo);
    printf("  DR2 = %p  &corto[1]  R/W2 = 11 (lect./escr.) LEN2 = 01 (2 bytes)\n", (void *)&corto[1]);
    printf("  DR7 = %08lX: L0 = L1 = L2 = 1\n\n", (unsigned long)d7);
    pokedr(h, 0, (uint64_t)&dato); pokedr(h, 1, (uint64_t)objetivo); pokedr(h, 2, (uint64_t)&corto[1]);
    if (pokedr(h, 7, d7) != 0) { perror("  PTRACE_POKEUSER DR7"); kill(h, SIGKILL); return; }
    printf("2) Corremos el hijo. Cada parada es una excepción #DB (vector 1):\n");
    for (int k = 0; k < 6; k++) {
        ptrace(PTRACE_CONT, h, 0, 0);
        waitpid(h, &st, 0);
        if (!WIFSTOPPED(st)) break;
        struct user_regs_struct r; ptrace(PTRACE_GETREGS, h, 0, &r);
        uint64_t d6 = peekdr(h, 6);
        printf("  parada: DR6 = %08lX  B0..B3 = %lu%lu%lu%lu  RIP = %llx",
               (unsigned long)d6, d6 >> 3 & 1, d6 >> 2 & 1, d6 >> 1 & 1, d6 & 1, r.rip);
        if (r.rip == (uint64_t)objetivo) printf("  = objetivo(): falta, antes de ejecutar\n");
        else printf("  después del acceso: trampa\n");
        pokedr(h, 6, 0);    // el manejador tiene que borrar DR6: el procesador no lo hace
    }
    printf("  el hijo terminó (sin parar en corto[2] = 7)\n\n");

    printf("3) Configuraciones que Linux rechaza al escribir DR7 (ptrace da EINVAL):\n");
    h = fork();
    if (h == 0) { ptrace(PTRACE_TRACEME, 0, 0, 0); raise(SIGSTOP); _exit(0); }
    waitpid(h, &st, 0);
    struct { const char *q; uint64_t dir; uint64_t d7; } malas[] = {
        {"ejecución con LEN = 11 (4 bytes)", (uint64_t)objetivo, dr7(0, 0, 3)},
        {"4 bytes en una dirección impar",   (uint64_t)&dato + 1, dr7(0, 1, 3)},
        {"R/W = 10, E/S (necesita CR4.DE)",  0x3F8, dr7(0, 2, 0)},
    };
    for (int i = 0; i < 3; i++) {
        pokedr(h, 0, malas[i].dir);
        long r = pokedr(h, 7, malas[i].d7);
        printf("  %-34s DR7 = %08lX  → %s\n", malas[i].q, (unsigned long)malas[i].d7, r ? "rechazado" : "aceptado");
    }
    kill(h, SIGKILL); waitpid(h, &st, 0);
}

int main(int argc, char **argv) {
    const char *m = argc > 1 ? argv[1] : "";
    setvbuf(stdout, 0, _IONBF, 0);
    instalar();
    if (!strcmp(m, "eflags")) modo_eflags();
    else if (!strcmp(m, "alineacion")) modo_alineacion();
    else if (!strcmp(m, "privilegiadas")) modo_privilegiadas();
    else if (!strcmp(m, "depuracion")) modo_depuracion();
    else { fprintf(stderr, "uso: %s eflags | alineacion | privilegiadas | depuracion\n", argv[0]); return 1; }
    return 0;
}
