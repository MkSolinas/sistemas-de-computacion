/* paginas.c - Clase 06: ver la paginación desde un proceso de usuario.
 *
 * Reserva 8 páginas, muestra cómo se descompone una dirección virtual
 * en los índices de la tabla de páginas de x86-64 (4 niveles) y consulta
 * /proc/self/pagemap antes y después de tocar cada página.
 *
 * Compilar:  gcc -O0 -g -o paginas paginas.c
 * Usar:      sudo ./paginas          (sin sudo, Linux oculta el marco físico)
 *            ./paginas pausa         (se detiene para mirar con htop o pmap)
 *            ./paginas chicas        (64 MB con páginas de 4 KB: cuenta fallos)
 *            ./paginas grandes       (64 MB con páginas de 2 MB: cuenta fallos)
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/resource.h>

#define NPAG 8

static int pm = -1;
static long PAG;

/* Lee la entrada de pagemap de la página virtual que contiene a v. */
static uint64_t entrada(void *v)
{
    uint64_t e = 0;
    off_t off = ((uintptr_t)v / PAG) * sizeof e;
    if (pm < 0 || pread(pm, &e, sizeof e, off) != sizeof e) return 0;
    return e;
}

static void mostrar(const char *titulo, char *buf)
{
    printf("\n%s\n", titulo);
    printf("pág  dirección virtual    P  marco físico (PFN)  dirección física\n");
    for (int i = 0; i < NPAG; i++) {
        char *v = buf + i * PAG;
        uint64_t e = entrada(v);
        int presente = (e >> 63) & 1;
        uint64_t pfn = e & ((1ULL << 55) - 1);
        printf("%3d  %p  %d  ", i, (void *)v, presente);
        if (!presente)      printf("%-18s  %s\n", "-", "-");
        else if (pfn == 0)  printf("%-18s  %s\n", "(oculto: usá sudo)", "-");
        else                printf("0x%-16llx  0x%llx\n", (unsigned long long)pfn,
                                   (unsigned long long)(pfn * PAG + ((uintptr_t)v % PAG)));
    }
}

static void pausa(int activa, const char *msg)
{
    if (!activa) return;
    printf("\n[%s] PID %d. Enter para seguir...", msg, getpid());
    fflush(stdout);
    getchar();
}

static long fallos(void)
{
    struct rusage r;
    getrusage(RUSAGE_SELF, &r);
    return r.ru_minflt;
}

/* Reserva 64 MB, los recorre y cuenta los fallos de página.
 * Con "grandes" le pide al núcleo páginas de 2 MB (huge pages). */
static int tamanos(int grandes)
{
    size_t n = 64UL << 20, H = 2UL << 20;
    char *b = mmap(NULL, n + H, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (b == MAP_FAILED) { perror("mmap"); return 1; }
    char *a = (char *)(((uintptr_t)b + H - 1) & ~(uintptr_t)(H - 1)); /* alineada a 2 MB */
    if (grandes && madvise(a, n, MADV_HUGEPAGE) != 0) perror("madvise");
    else if (!grandes) madvise(a, n, MADV_NOHUGEPAGE);

    long antes = fallos();
    for (size_t i = 0; i < n; i += 4096) a[i] = 1;   /* una escritura por cada 4 KB */
    long f = fallos() - antes;

    printf("64 MB con páginas %s: %ld fallos de página\n",
           grandes ? "de 2 MB" : "de 4 KB", f);
    fflush(stdout);
    char cmd[64];
    snprintf(cmd, sizeof cmd, "grep AnonHugePages /proc/%d/smaps_rollup", getpid());
    if (system(cmd) != 0) printf("(no se pudo leer smaps_rollup)\n");
    return 0;
}

int main(int argc, char **argv)
{
    if (argc > 1 && strcmp(argv[1], "chicas") == 0)   return tamanos(0);
    if (argc > 1 && strcmp(argv[1], "grandes") == 0)  return tamanos(1);

    int p = argc > 1 && strcmp(argv[1], "pausa") == 0;
    PAG = sysconf(_SC_PAGESIZE);
    pm = open("/proc/self/pagemap", O_RDONLY);

    printf("PID %d · tamaño de página: %ld bytes\n", getpid(), PAG);

    /* mmap entrega memoria alineada a página y todavía sin marcos físicos */
    char *buf = mmap(NULL, NPAG * PAG, PROT_READ | PROT_WRITE,
                     MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    if (buf == MAP_FAILED) { perror("mmap"); return 1; }

    /* Cómo usa la MMU una dirección virtual de 48 bits en x86-64 */
    uintptr_t va = (uintptr_t)(buf + 3 * PAG + 0x123);
    printf("\nDirección virtual de ejemplo: %p (página 3, byte 0x123)\n", (void *)va);
    printf("  PML4 (bits 47-39): %3lu\n", (va >> 39) & 0x1FF);
    printf("  PDPT (bits 38-30): %3lu\n", (va >> 30) & 0x1FF);
    printf("  PD   (bits 29-21): %3lu\n", (va >> 21) & 0x1FF);
    printf("  PT   (bits 20-12): %3lu\n", (va >> 12) & 0x1FF);
    printf("  desplazamiento (bits 11-0): 0x%03lx\n", va & 0xFFF);

    mostrar("1) Recién reservadas, sin tocar:", buf);
    pausa(p, "reservadas");

    for (int i = 0; i < NPAG; i += 2)      /* tocamos solo las páginas pares */
        buf[i * PAG] = 1;
    mostrar("2) Después de escribir en las páginas pares:", buf);
    pausa(p, "pares tocadas");

    for (int i = 1; i < NPAG; i += 2)
        buf[i * PAG] = 1;
    mostrar("3) Después de escribir en todas:", buf);

    munmap(buf, NPAG * PAG);
    if (pm >= 0) close(pm);
    return 0;
}
