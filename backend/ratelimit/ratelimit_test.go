package ratelimit

import (
	"testing"
	"time"
)

func TestLimiterBlocksAfterMaxAndResetsAfterWindow(t *testing.T) {
	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	l := New(3, 15*time.Minute)
	l.now = func() time.Time { return now }

	for i := 0; i < 3; i++ {
		if blocked, _ := l.Blocked("k"); blocked {
			t.Fatalf("bloqueou cedo demais, na tentativa %d", i+1)
		}
		l.Fail("k")
	}
	blocked, wait := l.Blocked("k")
	if !blocked || wait != 15*time.Minute {
		t.Fatalf("esperava bloqueio de 15m, veio blocked=%v wait=%v", blocked, wait)
	}
	if blocked, _ := l.Blocked("outra"); blocked {
		t.Error("chaves diferentes não podem se afetar")
	}

	now = now.Add(15 * time.Minute)
	if blocked, _ := l.Blocked("k"); blocked {
		t.Error("deveria liberar quando a janela acaba")
	}
}

func TestLimiterReset(t *testing.T) {
	l := New(1, time.Minute)
	l.Fail("k")
	if blocked, _ := l.Blocked("k"); !blocked {
		t.Fatal("deveria estar bloqueada")
	}
	l.Reset("k")
	if blocked, _ := l.Blocked("k"); blocked {
		t.Error("Reset deveria liberar a chave")
	}
}

func TestLimiterSweepRemovesExpired(t *testing.T) {
	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	l := New(5, time.Minute)
	l.now = func() time.Time { return now }

	l.Fail("antiga")
	now = now.Add(2 * time.Minute)
	l.Fail("nova")
	if _, ok := l.entries["antiga"]; ok {
		t.Error("entrada vencida deveria ter sido removida")
	}
}
