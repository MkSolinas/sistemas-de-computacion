/* overflow.c - Un programa vulnerable a desborde de buffer, para estudiarlo con gdb
 *
 * ¡Solo con fines didácticos! Las protecciones se desactivan a propósito.
 *
 * Compilar sin protección:  gcc -m32 -g -O0 -fno-stack-protector -no-pie -o overflow overflow.c
 * Compilar con protección:  gcc -m32 -g -O0 -fstack-protector-all -no-pie -o overflow_sp overflow.c
 *
 * Probar:  ./overflow secreto              (clave correcta)
 *          ./overflow hola                 (clave incorrecta)
 *          ./overflow AAAAAAAAAAAAAAAAAAAA (20 letras: pisa la variable autorizado)
 */
#include <stdio.h>
#include <string.h>

int verificar(const char *clave)
{
    int autorizado = 0;
    char buffer[16];

    strcpy(buffer, clave);          /* copia sin controlar el tamaño */
    if (strcmp(buffer, "secreto") == 0)
        autorizado = 1;
    return autorizado;
}

int main(int argc, char *argv[])
{
    if (argc < 2) {
        printf("Uso: %s <clave>\n", argv[0]);
        return 1;
    }
    if (verificar(argv[1]))
        printf("Acceso concedido\n");
    else
        printf("Acceso denegado\n");
    return 0;
}
