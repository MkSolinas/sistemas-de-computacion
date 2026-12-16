/* matriz.c: recorre una matriz de N x N enteros por filas o por columnas.
 * Sirve para observar la memoria de un proceso con htop, pmap, gdb,
 * /usr/bin/time -v y perf.
 *
 *   gcc -O0 -g -o matriz matriz.c
 *   ./matriz f          recorre por filas    (accesos contiguos)
 *   ./matriz c          recorre por columnas (saltos de N*4 bytes)
 *   ./matriz f pausa    se detiene antes y después del recorrido (Enter
 *                       para seguir), para mirarlo con htop, pmap o gdb
 */
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

#define N 4096                       /* 4096 x 4096 x 4 bytes = 64 MB */

static void pausa(const char *msg, int activa)
{
    if (!activa) return;
    printf("%s · Enter para seguir...", msg);
    fflush(stdout);
    getchar();
}

int main(int argc, char *argv[])
{
    char modo = (argc > 1) ? argv[1][0] : 'f';
    int pausar = (argc > 2);

    printf("PID %d · página de %ld bytes\n", getpid(), sysconf(_SC_PAGESIZE));

    /* malloc solo reserva espacio virtual: todavía no hay páginas físicas */
    int *m = malloc((size_t)N * N * sizeof(int));
    if (!m) { perror("malloc"); return 1; }
    printf("matriz de 64 MB en %p\n", (void *)m);
    pausa("1) reservada, sin tocar", pausar);

    long suma = 0;
    for (int k = 0; k < 4; k++)                       /* cuatro pasadas */
        for (int i = 0; i < N; i++)
            for (int j = 0; j < N; j++) {
                int *p = (modo == 'c') ? &m[(size_t)j * N + i]   /* columnas */
                                       : &m[(size_t)i * N + j];  /* filas    */
                *p += 1;            /* el primer acceso a cada página es un fallo */
                suma += *p;
            }

    printf("recorrido por %s, suma = %ld\n", modo == 'c' ? "columnas" : "filas", suma);
    pausa("2) recorrida", pausar);
    free(m);
    return 0;
}
