; skel.asm - Esqueleto para programas en NASM, 32 bits, Linux
; Copiá este archivo y escribí tu código donde dice "tu código acá".
;
; Compilar:  nasm -f elf32 -g -F dwarf skel.asm
; Enlazar:   ld -m elf_i386 -o skel skel.o
; Ejecutar:  ./skel ; echo $?      (muestra el código de salida)

section .data
        ; datos con valor inicial, por ejemplo:
        ; numero  dd 10
        ; texto   db "hola", 10

section .bss
        ; espacio sin inicializar, por ejemplo:
        ; buffer  resb 64

section .text
global _start
_start:
        ; ---- tu código acá ----

        mov     eax, 0          ; el valor de EAX se devuelve como código de salida

        ; ---- fin ----
        mov     ebx, eax        ; código de salida = EAX
        mov     eax, 1          ; sys_exit
        int     80h
