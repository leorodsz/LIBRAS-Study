// Package ratelimit limita tentativas repetidas (ex.: login) para dificultar
// ataques de força bruta. Guarda os contadores em memória: é suficiente para
// uma única instância da API, que é o caso do MVP. Com várias instâncias, os
// contadores teriam de ir para um armazenamento compartilhado (ex.: Redis).
package ratelimit

import (
	"sync"
	"time"
)

// Limiter conta falhas por chave (ex.: "email:ana@x.com") numa janela fixa.
// Depois de Max falhas dentro de Window, a chave fica bloqueada até a janela acabar.
//
// Uso: Acquire antes de verificar a senha, Fail se ela estiver errada e Release
// (com defer) ao terminar. Reservar a vaga antes é o que impede uma rajada de
// requisições simultâneas de passar toda junta, antes de a primeira falha contar.
type Limiter struct {
	Max    int
	Window time.Duration

	mu      sync.Mutex
	entries map[string]*entry
	now     func() time.Time // permite controlar o relógio nos testes
	swept   time.Time
}

type entry struct {
	failures int
	inFlight int // tentativas em andamento, ainda sem resultado
	resetAt  time.Time
}

// busyWait é a espera sugerida quando não há bloqueio, só tentativas demais em
// andamento ao mesmo tempo.
const busyWait = time.Second

func New(max int, window time.Duration) *Limiter {
	return &Limiter{Max: max, Window: window, entries: map[string]*entry{}, now: time.Now}
}

// Acquire reserva uma tentativa para a chave. Se as falhas já registradas mais
// as tentativas em andamento atingirem o limite, devolve false e quanto esperar.
// Quem recebe true deve chamar Release (ou Count) ao terminar.
func (l *Limiter) Acquire(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	l.sweep(now)
	e := l.current(key, now)
	if e.failures >= l.Max {
		return false, e.resetAt.Sub(now)
	}
	if e.failures+e.inFlight >= l.Max {
		return false, busyWait
	}
	e.inFlight++
	return true, 0
}

// Release devolve a vaga reservada por Acquire.
func (l *Limiter) Release(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	e, ok := l.entries[key]
	if !ok {
		return
	}
	if e.inFlight > 0 {
		e.inFlight--
	}
	if e.inFlight == 0 && e.failures == 0 {
		delete(l.entries, key)
	}
}

// Fail registra uma falha para a chave.
func (l *Limiter) Fail(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	l.current(key, l.now()).failures++
}

// Count transforma a vaga reservada por Acquire em tentativa contada, dispensando
// o Release. Serve para limitar o uso em si, não só as falhas (ex.: cadastros).
// É uma operação só para a mesma tentativa nunca ocupar duas vagas.
func (l *Limiter) Count(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	e := l.current(key, l.now())
	e.failures++
	if e.inFlight > 0 {
		e.inFlight--
	}
}

// Reset zera as falhas da chave (ex.: após um login bem-sucedido). As vagas em
// andamento continuam reservadas até o Release de cada uma.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	if e, ok := l.entries[key]; ok {
		e.failures = 0
	}
}

// current devolve a entrada da chave, criando-a ou iniciando uma nova janela se
// a anterior já venceu. Deve ser chamada com o mutex travado.
func (l *Limiter) current(key string, now time.Time) *entry {
	e, ok := l.entries[key]
	if !ok {
		e = &entry{resetAt: now.Add(l.Window)}
		l.entries[key] = e
	} else if !now.Before(e.resetAt) {
		e.failures = 0
		e.resetAt = now.Add(l.Window)
	}
	return e
}

// sweep remove entradas vencidas de tempos em tempos, para o mapa não crescer
// sem limite. Deve ser chamada com o mutex travado.
func (l *Limiter) sweep(now time.Time) {
	if now.Sub(l.swept) < l.Window {
		return
	}
	for k, e := range l.entries {
		if e.inFlight == 0 && !now.Before(e.resetAt) {
			delete(l.entries, k)
		}
	}
	l.swept = now
}
