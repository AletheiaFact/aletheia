# What counts as a checkable sentence

Used to label speeches for training and for scoring. Labellers read the
speech for context but judge one sentence at a time. They never see the
pipeline's output, and they apply the same standard whatever the party.

**Checkable (`1`)**: the sentence states, as fact, something about the world
outside the room that public evidence could show to be true or false. That
includes:

- numbers, dates, amounts, rankings, trends ("O desemprego caiu para 5,8%")
- what a law, bill, court, budget or official document says or did
- what a named person, party, government or company did, said or decided
- historical events and cause-effect stated as established fact, when the
  effect can be measured
- a fact inside an opinion ("É uma vergonha que 30 mil famílias estejam sem
  casa"), a rhetorical question or a call to action, when the fact stands
  on its own

**Not checkable (`0`)**:

- opinion, value judgement, insult, praise, metaphor with no factual core
- promise, wish, demand, prediction, "should" and "must"
- greetings, thanks, tributes with no verifiable event
- the running of the sitting itself: who has the floor, how the speaker or
  bench votes now, asking for time, reading out who is present
- the speaker's own feelings, intentions, or private experience nobody else
  could verify
- fragments that need another sentence to mean anything ("Isso é verdade.",
  "Foram muitos.") Resolve a pronoun from the speech, but if the sentence
  itself carries no claim after that, it is `0`
- vague quantities with no testable content ("muita gente sofre")

When in doubt, ask: could a checker write one search query or name one
document that would settle this sentence? If yes, `1`.
