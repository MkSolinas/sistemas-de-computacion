; hola.asm - Hola mundo en NASM, 32 bits, Linux
; Compilar:  nasm -f elf32 hola.asm
; Enlazar:   ld -m elf_i386 -o hola hola.o
; Ejecutar:  ./hola

section .data
mensaje  db "Hola, Sistemas de Computación!", 10
largo    equ $ - mensaje        ; $ = posición actual: largo de la cadena en bytes

section .text
global _start
_start:
    mov eax, 4                  ; sys_write
    mov ebx, 1                  ; descriptor 1 = salida estándar
    mov ecx, mensaje            ; dirección de la cadena
    mov edx, largo              ; cantidad de bytes
    int 80h                     ; llamada al sistema

    mov eax, 1                  ; sys_exit
    mov ebx, 0                  ; código de salida
    int 80h
