package controllers

import (
	"net/http/httptest"
	"testing"
)

func TestIPKey(t *testing.T) {
	tests := []struct {
		name       string
		remote     string
		xff        string
		trustProxy bool
		want       string
	}{
		{"IPv4", "203.0.113.7:5000", "", false, "ip:203.0.113.7"},
		{"IPv4 dentro de IPv6", "[::ffff:203.0.113.7]:5000", "", false, "ip:203.0.113.7"},
		{"IPv6 usa o bloco /64", "[2001:db8:1:2:aaaa::1]:5000", "", false, "ip:2001:db8:1:2::/64"},
		{"outro endereço do mesmo /64", "[2001:db8:1:2:bbbb::9]:5000", "", false, "ip:2001:db8:1:2::/64"},
		{"outro bloco IPv6", "[2001:db8:1:3::1]:5000", "", false, "ip:2001:db8:1:3::/64"},
		{"IPv6 com zona", "[fe80::1%eth0]:5000", "", false, "ip:fe80::/64"},
		{"sem proxy, ignora X-Forwarded-For", "203.0.113.7:5000", "198.51.100.1", false, "ip:203.0.113.7"},
		{"com proxy, usa o último IP", "10.0.0.1:5000", "1.2.3.4, 198.51.100.1", true, "ip:198.51.100.1"},
		{"com proxy, IPv6 usa o bloco /64", "10.0.0.1:5000", "2001:db8:1:2:cccc::3", true, "ip:2001:db8:1:2::/64"},
		{"com proxy, sem o header", "203.0.113.7:5000", "", true, "ip:203.0.113.7"},
		{"valor que não é IP", "10.0.0.1:5000", "lixo", true, "ip:lixo"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest("POST", "/auth/login", nil)
			r.RemoteAddr = tt.remote
			if tt.xff != "" {
				r.Header.Set("X-Forwarded-For", tt.xff)
			}
			if got := ipKey(r, tt.trustProxy); got != tt.want {
				t.Errorf("ipKey = %q, esperado %q", got, tt.want)
			}
		})
	}
}
