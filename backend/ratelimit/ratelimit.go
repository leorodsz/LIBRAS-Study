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
	resetAt  time.Time
}

func New(max int, window time.Duration) *Limiter {
	return &Limiter{Max: max, Window: window, entries: map[string]*entry{}, now: time.Now}
}

// Blocked informa se a chave atingiu o limite e por quanto tempo ainda fica bloqueada.
func (l *Limiter) Blocked(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	e, ok := l.entries[key]
	if !ok {
		return false, 0
	}
	now := l.now()
	if !now.Before(e.resetAt) {
		delete(l.entries, key)
		return false, 0
	}
	if e.failures >= l.Max {
		return true, e.resetAt.Sub(now)
	}
	return false, 0
}

// Fail registra uma falha para a chave.
func (l *Limiter) Fail(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	l.sweep(now)
	e, ok := l.entries[key]
	if !ok || !now.Before(e.resetAt) {
		e = &entry{resetAt: now.Add(l.Window)}
		l.entries[key] = e
	}
	e.failures++
}

// Reset zera a chave (ex.: após um login bem-sucedido).
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.entries, key)
}

// sweep remove entradas vencidas de tempos em tempos, para o mapa não crescer
// sem limite. Deve ser chamada com o mutex travado.
func (l *Limiter) sweep(now time.Time) {
	if now.Sub(l.swept) < l.Window {
		return
	}
	for k, e := range l.entries {
		if !now.Before(e.resetAt) {
			delete(l.entries, k)
		}
	}
	l.swept = now
}
