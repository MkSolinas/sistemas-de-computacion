// interrupciones.c - Clase 10: interrupciones y excepciones vistas desde Linux (x86-64)
//
//   gcc -O2 -o interrupciones interrupciones.c
//   ./interrupciones excepciones   # faltas y trampas: adónde apunta el RIP apilado
//   ./interrupciones pasoapaso     # TF = 1: una trampa #DB después de cada instrucción
//   ./interrupciones irq           # quién interrumpe a la máquina (/proc/interrupts)
//   ./interrupciones ruido         # cuántas veces interrumpen a este programa
//
// Linux traduce cada excepción en una señal y deja en el contexto de la señal
// el número de vector (trapno), el código de error (err) y el RIP que apiló el
// procesador. Con eso se ve la diferencia entre una falta y una trampa.
#define _GNU_SOURCE
#include <ctype.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sched.h>
#include <time.h>
#include <ucontext.h>
#include <sys/mman.h>
#include <x86intrin.h>

static const char *nombre_vector(long v) {
    switch (v) {
    case 0: return "#DE"; case 1: return "#DB"; case 3: return "#BP"; case 6: return "#UD";
    case 13: return "#GP"; case 14: return "#PF"; default: return "?";
    }
}

static void instalar(int sig, void (*f)(int, siginfo_t *, void *)) {
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_sigaction = f; sa.sa_flags = SA_SIGINFO | SA_NODEFER;
    sigaction(sig, &sa, 0);
}

// ================================================================ excepciones
// Cada prueba es una instrucción entre dos etiquetas: X_ini (la instrucción)
// y X_fin (la siguiente). El manejador compara el RIP apilado con las dos.
extern char de_ini[], de_fin[], ud_ini[], ud_fin[], bp_ini[], bp_fin[], pf_ini[], pf_fin[];

static volatile long e_trapno, e_err, e_veces;
static volatile uintptr_t e_rip, e_cr2;
static char *pagina;               // para el fallo de página
static volatile int repetir = 0;   // cuántas veces dejar que una falta se repita

static void manejador(int sig, siginfo_t *si, void *ctx) {
    ucontext_t *uc = ctx;
    greg_t *r = uc->uc_mcontext.gregs;
    (void)si;
    e_veces++;
    e_trapno = r[REG_TRAPNO]; e_err = r[REG_ERR]; e_rip = r[REG_RIP]; e_cr2 = r[REG_CR2];
    if (sig == SIGSEGV && e_trapno == 14) {
        // Falta de página: la arreglamos y volvemos sin tocar el RIP.
        // El procesador repite la instrucción, y esta vez funciona.
        mprotect(pagina, 4096, PROT_READ | PROT_WRITE);
        return;
    }
    // #DE y #UD son faltas: el RIP apunta a la instrucción que falló. Si
    // volviéramos sin tocarlo, se repetiría. La salteamos (salvo que se pida repetir).
    if (repetir > 0) { repetir--; return; }
    if (r[REG_RIP] == (greg_t)de_ini) r[REG_RIP] = (greg_t)de_fin;
    if (r[REG_RIP] == (greg_t)ud_ini) r[REG_RIP] = (greg_t)ud_fin;
}

static void informar(const char *que, char *ini, char *fin) {
    const char *donde = e_rip == (uintptr_t)ini ? "RIP = la instrucción  → falta"
                      : e_rip == (uintptr_t)fin ? "RIP = la siguiente    → trampa"
                      : "RIP = otro lugar";
    printf("  %-34s vector %2ld %-4s error %#-5lx %s\n", que, e_trapno, nombre_vector(e_trapno), e_err, donde);
}

__attribute__((noinline)) static void division(void) {
    __asm__ volatile("xor %%edx, %%edx\n\t xor %%ecx, %%ecx\n\t mov $1, %%eax\n"
                     ".globl de_ini, de_fin\n de_ini: div %%ecx\n de_fin:\n" ::: "rax", "rcx", "rdx", "cc");
}

static void modo_excepciones(void) {
    instalar(SIGFPE, manejador); instalar(SIGILL, manejador);
    instalar(SIGTRAP, manejador); instalar(SIGSEGV, manejador);

    printf("1) Cuatro excepciones. ¿Adónde apunta el RIP que apiló el procesador?\n");
    division();
    informar("DIV por cero", de_ini, de_fin);

    __asm__ volatile(".globl ud_ini, ud_fin\n ud_ini: ud2\n ud_fin:\n");
    informar("UD2 (código de operación inválido)", ud_ini, ud_fin);

    __asm__ volatile(".globl bp_ini, bp_fin\n bp_ini: int3\n bp_fin:\n");
    informar("INT3 (punto de ruptura)", bp_ini, bp_fin);

    pagina = mmap(0, 4096, PROT_READ, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    volatile char leer = pagina[0]; (void)leer;   // la página ya está presente (P = 1)
    e_veces = 0;
    __asm__ volatile(".globl pf_ini, pf_fin\n pf_ini: movb $42, (%0)\n pf_fin:\n" :: "r"(pagina) : "memory");
    informar("Escribir en una página de lectura", pf_ini, pf_fin);
    printf("    CR2 = %p: la dirección que falló\n", (void *)e_cr2);
    printf("    el manejador habilitó la escritura y volvió: la instrucción se repitió\n");
    printf("    y ahora pagina[0] = %d (el manejador corrió %ld vez)\n", pagina[0], e_veces);

    printf("\n2) La misma división, pero el manejador vuelve 4 veces sin mover el RIP:\n");
    e_veces = 0; repetir = 4;
    division();
    printf("  el manejador corrió %ld veces: la falta se repitió hasta que movimos el RIP\n", e_veces);
}

// ================================================================ paso a paso
extern char pp_ini[], pp_fin[];
static volatile long pp_trampas;
static uintptr_t pp_rips[64];

static void manejador_pp(int sig, siginfo_t *si, void *ctx) {
    ucontext_t *uc = ctx;
    greg_t *r = uc->uc_mcontext.gregs;
    (void)sig; (void)si;
    if (pp_trampas < 64) pp_rips[pp_trampas] = r[REG_RIP];
    pp_trampas++;
    if (r[REG_RIP] == (greg_t)pp_fin) r[REG_EFL] &= ~0x100L;   // apagar TF al llegar al final
}

static void modo_pasoapaso(void) {
    instalar(SIGTRAP, manejador_pp);
    printf("1) Pongo TF = 1 con POPF y ejecuto un lazo de 5 vueltas:\n");
    printf("     mov $5, %%ecx\n   1: add %%ecx, %%eax\n     dec %%ecx\n     jnz 1b\n\n");
    long eax;
    __asm__ volatile(
        "xor %%eax, %%eax\n\t"
        "pushfq\n\t orq $0x100, (%%rsp)\n\t popfq\n"   // TF = 1
        ".globl pp_ini, pp_fin\n pp_ini:\n\t"
        "mov $5, %%ecx\n"
        "1:\t add %%ecx, %%eax\n\t dec %%ecx\n\t jnz 1b\n"
        " pp_fin:\n\t nop\n"
        : "=&a"(eax) :: "rcx", "cc", "memory");
    printf("  trampas #DB recibidas: %ld  (suma = %ld)\n", pp_trampas, eax);
    printf("  RIP de cada trampa, relativo a pp_ini:\n   ");
    for (long i = 0; i < pp_trampas && i < 64; i++)
        printf(" +%lu", (unsigned long)(pp_rips[i] - (uintptr_t)pp_ini));
    printf("\n  pp_fin = +%lu\n", (unsigned long)(pp_fin - pp_ini));
}

// ================================================================ /proc/interrupts
#define MAXL 256
#define MAXC 64
typedef struct { char id[16]; unsigned long long c[MAXC]; char desc[160]; } linea_t;

static int leer_interrupts(linea_t *L, int *ncpu) {
    FILE *f = fopen("/proc/interrupts", "r");
    if (!f) { perror("/proc/interrupts"); exit(1); }
    char buf[4096]; int n = 0;
    if (!fgets(buf, sizeof buf, f)) exit(1);
    *ncpu = 0;
    for (char *p = buf; (p = strstr(p, "CPU")); p += 3) (*ncpu)++;
    while (fgets(buf, sizeof buf, f) && n < MAXL) {
        char *p = buf; while (*p == ' ') p++;
        char *dp = strchr(p, ':'); if (!dp) continue;
        *dp = 0; size_t li = strlen(p) < sizeof L[n].id ? strlen(p) : sizeof L[n].id - 1;
        memcpy(L[n].id, p, li); L[n].id[li] = 0; p = dp + 1;
        int k;
        for (k = 0; k < *ncpu; k++) {
            char *e; unsigned long long v = strtoull(p, &e, 10);
            if (e == p) break;
            L[n].c[k] = v; p = e;
        }
        for (; k < *ncpu; k++) L[n].c[k] = 0;
        while (*p == ' ') p++;
        p[strcspn(p, "\n")] = 0;
        // comprimir espacios
        char *o = L[n].desc; int esp = 0;
        for (; *p && o < L[n].desc + sizeof L[n].desc - 1; p++) {
            if (*p == ' ') { if (!esp) *o++ = ' '; esp = 1; } else { *o++ = *p; esp = 0; }
        }
        *o = 0; n++;
    }
    fclose(f);
    return n;
}

static void modo_irq(void) {
    static linea_t a[MAXL], b[MAXL];
    int nc, na = leer_interrupts(a, &nc);
    sleep(1);
    int nb = leer_interrupts(b, &nc);
    int ioapic = 0, msi = 0, otras = 0;
    printf("1) Las fuentes de interrupción de esta máquina (%d CPU), sumando todas las CPU:\n\n", nc);
    printf("  %-5s %10s %7s  %s\n", "IRQ", "total", "en 1 s", "controlador, entrada y dispositivo");
    for (int i = 0; i < nb; i++) {
        unsigned long long d = 0, tot = 0;
        for (int j = 0; j < na; j++) if (!strcmp(a[j].id, b[i].id))
            for (int k = 0; k < nc; k++) d += b[i].c[k] - a[j].c[k];
        for (int k = 0; k < nc; k++) tot += b[i].c[k];
        int num = isdigit((unsigned char)b[i].id[0]);
        if (num) {
            if (strstr(b[i].desc, "IO-APIC")) ioapic++; else if (strstr(b[i].desc, "MSI")) msi++; else otras++;
            if (tot == 0) continue;
        } else if (strcmp(b[i].id, "NMI") && strcmp(b[i].id, "LOC") && strcmp(b[i].id, "RES") &&
                   strcmp(b[i].id, "CAL") && strcmp(b[i].id, "TLB") && strcmp(b[i].id, "SPU")) continue;
        printf("  %-5s %10llu %7llu  %s\n", b[i].id, tot, d, b[i].desc);
    }
    printf("\n  Líneas numeradas: %d por el IO-APIC, %d por mensajes (MSI/MSI-X), %d de otro tipo.\n", ioapic, msi, otras);
    printf("\n2) El temporizador local (LOC) de cada CPU en ese segundo:\n  ");
    for (int i = 0; i < nb; i++) if (!strcmp(b[i].id, "LOC"))
        for (int j = 0; j < na; j++) if (!strcmp(a[j].id, "LOC"))
            for (int k = 0; k < nc; k++) printf(" CPU%d: %llu ", k, b[i].c[k] - a[j].c[k]);
    printf("\n");
}

// ================================================================ ruido
static void fijar_cpu(int c) {
    cpu_set_t s; CPU_ZERO(&s); CPU_SET(c, &s);
    sched_setaffinity(0, sizeof s, &s);
}

static unsigned long long loc_de_cpu(int cpu) {
    static linea_t L[MAXL]; int nc, n = leer_interrupts(L, &nc);
    for (int i = 0; i < n; i++) if (!strcmp(L[i].id, "LOC")) return L[i].c[cpu];
    return 0;
}

static void modo_ruido(void) {
    int cpu = 1;
    fijar_cpu(cpu);
    // calibrar ciclos del TSC por microsegundo
    struct timespec t0, t1; clock_gettime(CLOCK_MONOTONIC, &t0);
    unsigned long long c0 = __rdtsc();
    do clock_gettime(CLOCK_MONOTONIC, &t1); while ((t1.tv_sec - t0.tv_sec) * 1000000000L + (t1.tv_nsec - t0.tv_nsec) < 100000000L);
    double mhz = (double)(__rdtsc() - c0) / 100000.0;
    unsigned long long umbral = (unsigned long long)(mhz * 1.0);   // 1 µs sin avanzar = me interrumpieron

    printf("1) Un lazo lee el TSC sin parar durante 1 s, fijado a la CPU %d.\n", cpu);
    printf("   Si entre dos lecturas pasa más de 1 µs, alguien le sacó la CPU al programa.\n\n");
    unsigned long long hist[6] = {0}, total = 0, perdido = 0, maxg = 0;
    unsigned long long loc0 = loc_de_cpu(cpu);
    unsigned long long fin = __rdtsc() + (unsigned long long)(mhz * 1e6), ant = __rdtsc();
    for (;;) {
        unsigned long long t = __rdtsc(), g = t - ant;
        if (g > umbral) {
            double us = g / mhz;
            int b = us < 2 ? 0 : us < 5 ? 1 : us < 10 ? 2 : us < 50 ? 3 : us < 1000 ? 4 : 5;
            hist[b]++; total++; perdido += g; if (g > maxg) maxg = g;
        }
        ant = t;
        if (t > fin) break;
    }
    unsigned long long loc1 = loc_de_cpu(cpu);
    const char *rot[6] = {"1 a 2 µs", "2 a 5 µs", "5 a 10 µs", "10 a 50 µs", "50 µs a 1 ms", "más de 1 ms"};
    printf("  huecos de más de 1 µs: %llu\n", total);
    for (int i = 0; i < 6; i++) if (hist[i]) printf("    %-13s %6llu\n", rot[i], hist[i]);
    printf("  el más largo: %.1f µs; tiempo perdido en total: %.3f ms de 1000\n", maxg / mhz, perdido / mhz / 1000.0);
    printf("\n2) En el mismo segundo, /proc/interrupts contó %llu interrupciones del\n", loc1 - loc0);
    printf("   temporizador local (LOC) en la CPU %d. (TSC a %.0f MHz)\n", cpu, mhz);
}

int main(int argc, char **argv) {
    setvbuf(stdout, 0, _IONBF, 0);
    const char *m = argc > 1 ? argv[1] : "";
    if (!strcmp(m, "excepciones")) modo_excepciones();
    else if (!strcmp(m, "pasoapaso")) modo_pasoapaso();
    else if (!strcmp(m, "irq")) modo_irq();
    else if (!strcmp(m, "ruido")) modo_ruido();
    else { fprintf(stderr, "uso: %s excepciones | pasoapaso | irq | ruido\n", argv[0]); return 1; }
    return 0;
}
