/*
 * tareas.c - Clase 09 de Sistemas de Computación (FCEFyN, UNC)
 *
 * La conmutación de tareas vista desde un programa de usuario en Linux x86-64:
 *   - el registro de tarea (TR) y la LDT, leídos con STR y SLDT;
 *   - la bandera NT y el IRET que, en modo protegido, volvía a la tarea anterior;
 *   - cuánto cuesta un cambio de contexto hecho por software, como lo hace Linux.
 *
 * Compilar:
 *   gcc -O2 -o tareas tareas.c -pthread
 *
 * Uso:
 *   ./tareas tr       STR y SLDT: qué TSS y qué LDT usa el proceso
 *   ./tareas nt       la bandera NT y el IRET de una tarea anidada
 *   ./tareas cambio   cuánto tarda un cambio de contexto entre procesos e hilos
 *
 * Requisitos: Linux x86-64 con modify_ldt (CONFIG_MODIFY_LDT_SYSCALL).
 * Ubuntu, Debian y Fedora lo traen.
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
#include <sched.h>
#include <pthread.h>
#include <time.h>
#include <ucontext.h>
#include <x86intrin.h>
#include <sys/wait.h>
#include <sys/syscall.h>
#include <asm/ldt.h>

#define NT (1UL << 14)                 /* bandera NT: bit 14 de EFLAGS */

/* ---------- Atrapar #GP sin morir: SIGSEGV con el número de excepción ---------- */
static sigjmp_buf salto;
static volatile int exc, senal;
static volatile long cod_error;

static void manejador(int s, siginfo_t *si, void *ctx)
{
    ucontext_t *uc = ctx;
    (void)si;
    senal = s;
    exc = (int)uc->uc_mcontext.gregs[REG_TRAPNO];
    cod_error = uc->uc_mcontext.gregs[REG_ERR];
    siglongjmp(salto, 1);
}

static void instalar(void)
{
    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_sigaction = manejador;
    sa.sa_flags = SA_SIGINFO | SA_NODEFER;
    sigaction(SIGSEGV, &sa, NULL);
    sigaction(SIGBUS, &sa, NULL);
}

#define PROBAR(texto, codigo) do {                                          \
    if (!sigsetjmp(salto, 1)) { codigo; printf("  %-44s se ejecutó\n", texto); } \
    else printf("  %-44s %s → excepción %d (%s), código de error %#lx\n", texto,  \
                senal == SIGSEGV ? "SIGSEGV" : "SIGBUS", exc,                 \
                exc == 13 ? "#GP" : "?", cod_error);                          \
} while (0)

static void selector(const char *nombre, uint16_t s)
{
    printf("  %-5s = 0x%04x  índice %2u  TI %u (%s)  RPL %u\n", nombre, s,
           s >> 3, (s >> 2) & 1, (s & 4) ? "LDT" : "GDT", s & 3);
}

static uint64_t leer_flags(void)
{
    uint64_t f;
    __asm__ volatile("pushfq; popq %0" : "=r"(f));
    return f;
}

/* ============================== ./tareas tr ============================== */
static void modo_tr(void)
{
    uint16_t tr = 0, ldtr = 0;
    instalar();

    printf("1) STR y SLDT leen la parte visible de TR y de LDTR:\n");
    PROBAR("STR", __asm__ volatile("str %0" : "=m"(tr)));
    PROBAR("SLDT", __asm__ volatile("sldt %0" : "=m"(ldtr)));
    selector("TR", tr);
    selector("LDTR", ldtr);

    printf("\n2) Creo una LDT con modify_ldt() y vuelvo a leer LDTR:\n");
    struct user_desc d;
    memset(&d, 0, sizeof d);
    d.entry_number = 0; d.base_addr = 0; d.limit = 0xfff;
    d.seg_32bit = 1; d.contents = 0;              /* datos, R/W */
    long r = syscall(SYS_modify_ldt, 1, &d, sizeof d);
    printf("  modify_ldt = %ld\n", r);
    __asm__ volatile("sldt %0" : "=m"(ldtr));
    selector("LDTR", ldtr);

    printf("\n3) ¿Cuánto tarda STR? (ciclos del contador de tiempo, mediana de 1000)\n");
    uint64_t c[1000];
    for (int i = 0; i < 1000; i++) {
        uint64_t t0 = __rdtsc();
        __asm__ volatile("str %0" : "=m"(tr));
        c[i] = __rdtsc() - t0;
    }
    for (int i = 1; i < 1000; i++)          /* ordenamiento por inserción */
        for (int j = i; j > 0 && c[j] < c[j - 1]; j--) { uint64_t t = c[j]; c[j] = c[j - 1]; c[j - 1] = t; }
    uint64_t base[1000];
    for (int i = 0; i < 1000; i++) {
        uint64_t t0 = __rdtsc();
        __asm__ volatile("mov %%ds, %0" : "=r"(tr));
        base[i] = __rdtsc() - t0;
    }
    for (int i = 1; i < 1000; i++)
        for (int j = i; j > 0 && base[j] < base[j - 1]; j--) { uint64_t t = base[j]; base[j] = base[j - 1]; base[j - 1] = t; }
    printf("  MOV r16, DS (instrucción común)  %6lu ciclos\n", (unsigned long)base[500]);
    printf("  STR                              %6lu ciclos\n", (unsigned long)c[500]);

    printf("\n4) Cuatro procesos, uno en cada CPU, leen su TR:\n");
    int ncpu = (int)sysconf(_SC_NPROCESSORS_ONLN);
    if (ncpu > 4) ncpu = 4;
    for (int cpu = 0; cpu < ncpu; cpu++) {
        if (fork() == 0) {
            cpu_set_t set; CPU_ZERO(&set); CPU_SET(cpu, &set);
            sched_setaffinity(0, sizeof set, &set);
            uint16_t t;
            __asm__ volatile("str %0" : "=m"(t));
            printf("  PID %d en la CPU %d: TR = 0x%04x\n", getpid(), sched_getcpu(), t);
            exit(0);
        }
        wait(NULL);
    }
}

/* ============================== ./tareas nt ============================== */
/* IRETQ a la instrucción siguiente, en el mismo nivel. "extra" puede tocar la
 * imagen de RFLAGS que IRETQ va a sacar de la pila. */
#define IRETQ(extra) __asm__ volatile(                                  \
    "mov %%rsp, %%rdx\n\t"                                              \
    "mov %%ss, %%eax\n\t push %%rax\n\t"     /* SS     */               \
    "push %%rdx\n\t"                         /* RSP    */               \
    "pushfq\n\t" extra                       /* RFLAGS */               \
    "mov %%cs, %%eax\n\t push %%rax\n\t"     /* CS     */               \
    "lea 1f(%%rip), %%rax\n\t push %%rax\n\t" /* RIP   */               \
    "iretq\n1:" ::: "rax", "rdx", "memory", "cc")

static void poner_nt(void)  { __asm__ volatile("pushfq; orq  $0x4000, (%%rsp); popfq" ::: "memory", "cc"); }
static void sacar_nt(void)  { __asm__ volatile("pushfq; andq $~0x4000, (%%rsp); popfq" ::: "memory", "cc"); }
static const char *nt_txt(void) { return (leer_flags() & NT) ? "NT = 1" : "NT = 0"; }

static void modo_nt(void)
{
    instalar();
    printf("1) NT no está protegida: POPF la cambia desde el nivel 3.\n");
    printf("  EFLAGS = %#06lx  %s\n", (unsigned long)leer_flags(), nt_txt());
    poner_nt();
    printf("  POPF con el bit 14 en 1\n");
    printf("  EFLAGS = %#06lx  %s\n", (unsigned long)leer_flags(), nt_txt());
    syscall(SYS_getpid);
    printf("  después de una llamada al sistema: %s\n", nt_txt());
    sacar_nt();

    printf("\n2) IRET con NT = 0 en EFLAGS: retorno común.\n");
    PROBAR("IRETQ con NT = 0", IRETQ(""));
    PROBAR("IRETQ con NT = 0, y NT = 1 en la imagen", IRETQ("orq $0x4000, (%%rsp)\n\t"));
    printf("  %s: IRET solo cargó EFLAGS desde la pila.\n", nt_txt());

    printf("\n3) IRET con NT = 1 en EFLAGS: en modo protegido sería volver a la tarea\n"
           "   anterior (la del campo de enlace del TSS). En modo de 64 bits:\n");
    PROBAR("IRETQ con NT = 1", IRETQ(""));
    sacar_nt();
    printf("  %s\n", nt_txt());
}

/* ============================= ./tareas cambio ============================= */
#define VUELTAS 200000

static double ahora(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec + t.tv_nsec * 1e-9;
}

static void fijar_cpu(int cpu)
{
    cpu_set_t set; CPU_ZERO(&set); CPU_SET(cpu, &set);
    sched_setaffinity(0, sizeof set, &set);
}

static int ida[2], vuelta[2];

static void enviar(int fd, char *b) { if (write(fd, b, 1) != 1) { perror("write"); exit(1); } }
static void recibir(int fd, char *b) { if (read(fd, b, 1) != 1) { perror("read"); exit(1); } }
static void tuberia(int p[2]) { if (pipe(p)) { perror("pipe"); exit(1); } }

static void *eco(void *arg)
{
    (void)arg;
    char b;
    fijar_cpu(0);
    for (int i = 0; i < VUELTAS; i++) {
        recibir(ida[0], &b);
        enviar(vuelta[1], &b);
    }
    return NULL;
}

static long cambios(void)
{
    FILE *f = fopen("/proc/self/status", "r");
    char l[256]; long v = 0, nv = 0;
    while (f && fgets(l, sizeof l, f)) {
        sscanf(l, "voluntary_ctxt_switches: %ld", &v);
        sscanf(l, "nonvoluntary_ctxt_switches: %ld", &nv);
    }
    if (f) fclose(f);
    return v + nv;
}

static double ping_pong(int hilos, long *nc)
{
    char b = 'x';
    tuberia(ida); tuberia(vuelta);
    pthread_t th; pid_t pid = 0;
    fijar_cpu(0);
    if (hilos) pthread_create(&th, NULL, eco, NULL);
    else if ((pid = fork()) == 0) { eco(NULL); _exit(0); }
    long c0 = cambios();
    double t0 = ahora();
    for (int i = 0; i < VUELTAS; i++) {
        enviar(ida[1], &b);
        recibir(vuelta[0], &b);
    }
    double t = ahora() - t0;
    *nc = cambios() - c0;
    if (hilos) pthread_join(th, NULL); else waitpid(pid, NULL, 0);
    close(ida[0]); close(ida[1]); close(vuelta[0]); close(vuelta[1]);
    return t;
}

static void modo_cambio(void)
{
    long nc;
    printf("Dos tareas en la misma CPU se pasan un byte por tuberías %d veces.\n"
           "Cada ida y vuelta son 2 cambios de contexto (y 4 llamadas al sistema).\n\n", VUELTAS);

    /* Referencia: lo que cuestan las 4 llamadas al sistema sin cambiar de tarea */
    fijar_cpu(0);
    char b = 'x'; int p[2]; tuberia(p);
    double t0 = ahora();
    for (int i = 0; i < VUELTAS; i++) { enviar(p[1], &b); recibir(p[0], &b); }
    double sola = (ahora() - t0) * 2;      /* 4 llamadas por vuelta, como arriba */
    close(p[0]); close(p[1]);

    double tp = ping_pong(0, &nc);
    printf("  %-34s %8.2f µs por cambio   (esta tarea se bloqueó %ld veces)\n", "Procesos (cambia CR3):",
           tp / (2.0 * VUELTAS) * 1e6, nc);
    double th = ping_pong(1, &nc);
    printf("  %-34s %8.2f µs por cambio   (esta tarea se bloqueó %ld veces)\n", "Hilos (mismo CR3):",
           th / (2.0 * VUELTAS) * 1e6, nc);
    printf("  %-34s %8.2f µs por vuelta\n", "Solo las 4 llamadas, sin cambio:", sola / VUELTAS * 1e6);
    printf("\n  Descontando las llamadas: unos %.2f µs por cambio entre procesos\n"
           "  y %.2f µs entre hilos.\n",
           (tp - sola) / (2.0 * VUELTAS) * 1e6, (th - sola) / (2.0 * VUELTAS) * 1e6);
}

int main(int argc, char **argv)
{
    setvbuf(stdout, NULL, _IONBF, 0);
    const char *m = argc > 1 ? argv[1] : "";
    if (!strcmp(m, "tr")) modo_tr();
    else if (!strcmp(m, "nt")) modo_nt();
    else if (!strcmp(m, "cambio")) modo_cambio();
    else { fprintf(stderr, "uso: %s tr | nt | cambio\n", argv[0]); return 1; }
    return 0;
}
