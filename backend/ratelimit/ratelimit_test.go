package ratelimit

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// attempt simula uma tentativa completa com senha errada.
func attempt(l *Limiter, key string) bool {
	ok, _ := l.Acquire(key)
	if !ok {
		return false
	}
	defer l.Release(key)
	l.Fail(key)
	return true
}

func TestLimiterBlocksAfterMaxAndResetsAfterWindow(t *testing.T) {
	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	l := New(3, 15*time.Minute)
	l.now = func() time.Time { return now }

	for i := 0; i < 3; i++ {
		if !attempt(l, "k") {
			t.Fatalf("bloqueou cedo demais, na tentativa %d", i+1)
		}
	}
	ok, wait := l.Acquire("k")
	if ok || wait != 15*time.Minute {
		t.Fatalf("esperava bloqueio de 15m, veio ok=%v wait=%v", ok, wait)
	}
	if !attempt(l, "outra") {
		t.Error("chaves diferentes não podem se afetar")
	}

	now = now.Add(15 * time.Minute)
	if !attempt(l, "k") {
		t.Error("deveria liberar quando a janela acaba")
	}
}

func TestLimiterReset(t *testing.T) {
	l := New(1, time.Minute)
	attempt(l, "k")
	if attempt(l, "k") {
		t.Fatal("deveria estar bloqueada")
	}
	l.Reset("k")
	if !attempt(l, "k") {
		t.Error("Reset deveria liberar a chave")
	}
}

// Regressão: tentativas simultâneas passavam todas pela checagem antes de a
// primeira falha ser contada.
func TestLimiterCountsAttemptsInFlight(t *testing.T) {
	l := New(5, time.Minute)
	var allowed atomic.Int32
	var acquired, done sync.WaitGroup
	acquired.Add(100)
	for range 100 {
		done.Go(func() {
			ok, wait := l.Acquire("k")
			acquired.Done()
			if !ok {
				if wait <= 0 {
					t.Error("bloqueio deveria informar quanto esperar")
				}
				return
			}
			defer l.Release("k")
			allowed.Add(1)
			acquired.Wait() // só termina depois que todas tentaram entrar
			l.Fail("k")
		})
	}
	done.Wait()
	if n := allowed.Load(); n != 5 {
		t.Errorf("esperava 5 tentativas liberadas, foram %d", n)
	}
}

// Count troca a reserva pela contagem: com limite 3, cabem exatamente 3, e
// nenhuma tentativa pode ocupar duas vagas no caminho.
func TestLimiterCountUsesOneSlotPerAttempt(t *testing.T) {
	l := New(3, time.Minute)
	for i := range 3 {
		if ok, _ := l.Acquire("k"); !ok {
			t.Fatalf("tentativa %d deveria caber no limite", i+1)
		}
		l.Count("k")
	}
	if ok, wait := l.Acquire("k"); ok || wait <= time.Second {
		t.Errorf("limite cheio deveria bloquear até a janela acabar; ok=%v wait=%v", ok, wait)
	}
}

func TestLimiterReleaseWithoutFailureFreesSlot(t *testing.T) {
	l := New(1, time.Minute)
	for i := range 10 {
		if ok, _ := l.Acquire("k"); !ok {
			t.Fatalf("tentativa %d sem falhas anteriores não deveria ser bloqueada", i+1)
		}
		l.Release("k")
	}
	if len(l.entries) != 0 {
		t.Error("chave sem falhas nem tentativas em andamento deveria sair da memória")
	}
}

// Um login certo zera as falhas, mas não pode liberar as vagas de quem ainda
// está tentando.
func TestLimiterResetKeepsInFlight(t *testing.T) {
	l := New(2, time.Minute)
	l.Acquire("k")
	l.Acquire("k")
	l.Reset("k")
	if ok, _ := l.Acquire("k"); ok {
		t.Error("as duas vagas ainda estão em uso")
	}
}

func TestLimiterSweepRemovesExpired(t *testing.T) {
	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	l := New(5, time.Minute)
	l.now = func() time.Time { return now }

	attempt(l, "antiga")
	l.Acquire("em andamento")
	now = now.Add(2 * time.Minute)
	attempt(l, "nova")
	if _, ok := l.entries["antiga"]; ok {
		t.Error("entrada vencida deveria ter sido removida")
	}
	if _, ok := l.entries["em andamento"]; !ok {
		t.Error("entrada com tentativa em andamento não pode ser removida")
	}
}
