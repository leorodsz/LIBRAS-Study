package services

import (
	"slices"

	"libras_study/models"
)

// A trilha fica no servidor, e não no site, porque é ela que define o XP: se
// viesse do navegador, qualquer pessoa poderia inventar pontos.
//
// A ordem importa: cada lição só abre depois da anterior. Pode-se acrescentar
// lições no fim ou no meio, mas o Id de uma lição publicada não deve mudar,
// porque é ele que fica gravado no progresso das pessoas.
//
// Os ids dos sinais são os mesmos do site (frontend/src/pratica/reconhecimento/sinais.ts).
const (
	unitLetters  = "Primeiras letras"
	unitWords    = "Soletrar palavras"
	unitGestures = "Gestos conhecidos"
)

var lessons = []models.Lesson{
	{Id: "letras-a-l", Unidade: unitLetters, Titulo: "Letras A e L", Descricao: "Comece com duas letras bem diferentes.",
		Sinais: []string{"a", "l"}, XP: 10},
	{Id: "letras-i-o", Unidade: unitLetters, Titulo: "Letras I e O", Descricao: "Com elas você já escreve “OI”.",
		Sinais: []string{"i", "o"}, XP: 10},
	{Id: "letras-c-e", Unidade: unitLetters, Titulo: "Letras C e E", Descricao: "Atenção à curva dos dedos.",
		Sinais: []string{"c", "e"}, XP: 10},
	{Id: "letras-revisao", Unidade: unitLetters, Titulo: "Revisão das letras", Descricao: "As seis letras, agora misturadas.",
		Sinais: []string{"a", "c", "e", "i", "l", "o"}, XP: 15},
	{Id: "palavras-curtas", Unidade: unitWords, Titulo: "Primeiras palavras", Descricao: "Soletre palavras de duas e três letras.",
		Sinais: []string{"a", "e", "i", "l", "o"}, XP: 15,
		Palavras: []models.Word{word("OI", "o", "i"), word("OLÁ", "o", "l", "a"), word("LEI", "l", "e", "i")}},
	{Id: "palavras-medias", Unidade: unitWords, Titulo: "Palavras maiores", Descricao: "Quatro letras, sem perder o ritmo.",
		Sinais: []string{"a", "c", "e", "i", "l", "o"}, XP: 15,
		Palavras: []models.Word{word("COLA", "c", "o", "l", "a"), word("CEIA", "c", "e", "i", "a"), word("ÓLEO", "o", "l", "e", "o")}},
	{Id: "palavras-nomes", Unidade: unitWords, Titulo: "Nomes de pessoas", Descricao: "Soletrar o nome é o uso mais comum do alfabeto manual.",
		Sinais: []string{"a", "c", "e", "i", "l", "o"}, XP: 20,
		Palavras: []models.Word{word("CAIO", "c", "a", "i", "o"), word("ALICE", "a", "l", "i", "c", "e"), word("LEILA", "l", "e", "i", "l", "a")}},
	{Id: "gestos", Unidade: unitGestures, Titulo: "Eu te amo e De boa", Descricao: "Dois gestos que muita gente reconhece.",
		Sinais: []string{"eu-te-amo", "de-boa"}, XP: 10},
}

func word(text string, signs ...string) models.Word {
	return models.Word{Texto: text, Sinais: signs}
}

// Lessons devolve a trilha na ordem em que deve ser feita.
func Lessons() []models.Lesson {
	list := slices.Clone(lessons)
	for i := range list {
		if list[i].Palavras == nil {
			list[i].Palavras = []models.Word{} // no JSON, [] em vez de null
		}
	}
	return list
}

// FindLesson busca uma lição pelo id.
func FindLesson(id string) (models.Lesson, bool) {
	i := lessonIndex(id)
	if i < 0 {
		return models.Lesson{}, false
	}
	return lessons[i], true
}

func lessonIndex(id string) int {
	return slices.IndexFunc(lessons, func(l models.Lesson) bool { return l.Id == id })
}
