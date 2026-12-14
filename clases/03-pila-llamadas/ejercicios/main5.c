/* main5.c - Programa en C que llama a rutinas escritas en ensamblador (sub5.asm)
 *
 * Compilar:  nasm -f elf32 -g -F dwarf sub5.asm
 *            gcc -m32 -no-pie -g -o main5 main5.c sub5.o
 * Ejecutar:  ./main5
 *
 * En un Linux de 64 bits hace falta antes: sudo apt install gcc-multilib nasm
 */
#include <stdio.h>

/* Definidas en sub5.asm, respetando la convención cdecl */
void calc_sum(int n, int *sump);
int  suma_arreglo(const int *v, int n);
void imprimir_suma(int n);          /* llama a printf desde ensamblador */

int main(void)
{
    int n, resultado;
    int datos[] = { 3, 1, 4, 1, 5, 9, 2, 6 };

    printf("Ingresá un número: ");
    if (scanf("%d", &n) != 1)
        return 1;

    calc_sum(n, &resultado);
    printf("calc_sum:     1 + ... + %d = %d\n", n, resultado);

    printf("suma_arreglo: %d\n", suma_arreglo(datos, 8));

    imprimir_suma(n);
    return 0;
}
