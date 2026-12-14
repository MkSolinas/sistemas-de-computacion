; sub5.asm - Rutinas en ensamblador llamadas desde C (main5.c)
; Todas siguen la convención cdecl de 32 bits:
;   - parámetros en la pila, empujados de derecha a izquierda
;   - el primero está en [ebp+8], el segundo en [ebp+12], ...
;   - el resultado entero vuelve en EAX
;   - hay que preservar EBX, ESI, EDI y EBP; EAX, ECX y EDX se pueden usar libremente
;
; Compilar:  nasm -f elf32 -g -F dwarf sub5.asm
;            gcc -m32 -no-pie -g -o main5 main5.c sub5.o

extern printf

section .data
formato db "imprimir_suma: 1 + ... + %d = %d (impreso desde ensamblador)", 10, 0

section .text
global calc_sum, suma_arreglo, imprimir_suma

; void calc_sum(int n, int *sump)
; Suma 1 + 2 + ... + n y deja el resultado en *sump.
calc_sum:
        push    ebp
        mov     ebp, esp
        sub     esp, 4                  ; variable local sum en [ebp-4]
        mov     dword [ebp-4], 0        ; sum = 0
        mov     ecx, 1                  ; i = 1 (ECX: no hace falta preservarlo)
.for:
        cmp     ecx, [ebp+8]            ; ¿i <= n?
        jnle    .fin
        add     [ebp-4], ecx            ; sum += i
        inc     ecx
        jmp     .for
.fin:
        mov     ecx, [ebp+12]           ; ecx = sump
        mov     eax, [ebp-4]            ; eax = sum
        mov     [ecx], eax              ; *sump = sum
        mov     esp, ebp
        pop     ebp
        ret

; int suma_arreglo(const int *v, int n)
; Devuelve en EAX la suma de los n enteros de v. Usa ESI, así que lo preserva.
suma_arreglo:
        push    ebp
        mov     ebp, esp
        push    esi                     ; ESI es del llamador: hay que guardarlo
        mov     esi, [ebp+8]            ; esi = v
        mov     ecx, [ebp+12]           ; ecx = n
        xor     eax, eax                ; eax = 0
        jecxz   .fin
.ciclo:
        add     eax, [esi]              ; eax += *v
        add     esi, 4                  ; siguiente entero (4 bytes)
        loop    .ciclo                  ; ecx--, repite si ecx != 0
.fin:
        pop     esi                     ; restaurar ESI
        pop     ebp
        ret

; void imprimir_suma(int n)
; Llama a calc_sum y después a printf, igual que lo haría un programa en C.
imprimir_suma:
        push    ebp
        mov     ebp, esp
        sub     esp, 4                  ; local: resultado en [ebp-4]

        lea     eax, [ebp-4]            ; eax = &resultado
        push    eax                     ; 2.º parámetro
        push    dword [ebp+8]           ; 1.er parámetro: n
        call    calc_sum
        add     esp, 8                  ; el llamador limpia

        push    dword [ebp-4]           ; 3.er parámetro de printf: resultado
        push    dword [ebp+8]           ; 2.º: n
        push    formato                 ; 1.º: la cadena de formato
        call    printf
        add     esp, 12

        mov     esp, ebp
        pop     ebp
        ret

; Le indica al enlazador que este módulo no necesita una pila ejecutable
section .note.GNU-stack noalloc noexec nowrite progbits
