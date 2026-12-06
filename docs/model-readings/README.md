# Readings by a live model

Every sample case read by `deepseek/deepseek-v4.1-flash-1017` through the API, after the quote check. Written by `pnpm --filter @notarity-lens/api read:live --save`; a model's wording changes from run to run, so a new run will not match this one word for word.

In each table, “model” means the value and its quotes came from the model and the quotes were found in the document. “rules” means the model left the fact out and the rule-based reader supplied it.

## Joshua Timms

Lives in New York, needs a Spanish NIE, and the original goes to Barcelona. 8 quotes found in the documents, 0 removed; added by the rule-based reader: shippingAddress, hardCopy. Full reading: [joshua.json](joshua.json).

| Fact | Value | Status | Read by | First quote |
|---|---|---|---|---|
| countryOfUse | "ES" | inferred | model | “obtaining a Foreign Identity Number (“NIE”) on behalf of the Grantor before the Spanish tax authorities” (p. 1) |
| recommendedProduct | "nie_number_application" | inferred | model | “obtaining a Foreign Identity Number (“NIE”) on behalf of the Grantor before the Spanish tax authorities” (p. 1) |
| requiredCompanionDocument | "nie_personal_data" | inferred | rules | “DATOS DEL EXTRANJERO” (p. 1) |
| participant | "Joshua Timms" | inferred | model | “Joshua Timms, of legal age, of American nationality, unmarried, with domicile at 350 5th Avenue, New York, NY 10118, USA” (p. 1) |
| participantEmail | "joshua.timms@example.com" | inferred | model | “E-mail: joshua.timms@example.com” (p. 1) |
| participantPhone | "+12125550174" | inferred | model | “Teléfono móvil: +12125550174” (p. 1) |
| billingAddress | "350 5th Avenue, New York, NY 10118, USA" | inferred | model | “with domicile at 350 5th Avenue, New York, NY 10118, USA” (p. 1) |
| shippingAddress | "Carrer de Mallorca 401, 08013 Barcelona, Spain" | needs_review | rules | “Carrer de Mallorca 401, 08013 Barcelona, Spain” (p. 1) |
| apostille | true | inferred | model | “[Legalisation of the Notary's signature by means of an “Apostille” under The Hague Convention of October 5, 1961]” (p. 2) |
| hardCopy | true | needs_review | rules |  |

The model on the country of use: “The power of attorney is for obtaining a Spanish NIE before Spanish authorities, so Spain is the country of use.”

## Robert Stevens

Power of attorney for a shareholders' meeting in Vilnius. 5 quotes found in the documents, 0 removed; added by the rule-based reader: hardCopy, apostille. Full reading: [robert.json](robert.json).

| Fact | Value | Status | Read by | First quote |
|---|---|---|---|---|
| countryOfUse | "LT" | inferred | model | “to attend and represent the Principal at the Extraordinary Shareholders' Meeting of Baltic Tech Solutions UAB, scheduled to be held on January 20, 2027, in Vilnius, Lithuania” (p. 1) |
| recommendedProduct | "signature_notarisation" | inferred | model | “SPECIAL POWER OF ATTORNEY” (p. 1) |
| participant | "Robert Stevens" | inferred | model | “Robert Stevens, born on May 15, 1980, holder of Passport No. LT01234567” (p. 1) |
| billingAddress | "Savanorių pr. 120, Kaunas, 44148, Kauno apskr., Lithuania" | inferred | model | “residing at Savanorių pr. 120, Kaunas, 44148, Kauno apskr., Lithuania” (p. 1) |
| apostille | false | inferred | rules |  |
| hardCopy | false | inferred | rules |  |

The model on the country of use: “The power of attorney is to be used for a shareholders' meeting of a Lithuanian company held in Vilnius, Lithuania.”

## Elizabeth Midgley

Founding an Austrian FlexCo from London with a co-founder. 8 quotes found in the documents, 0 removed; added by the rule-based reader: hardCopy. Full reading: [elizabeth.json](elizabeth.json).

| Fact | Value | Status | Read by | First quote |
|---|---|---|---|---|
| countryOfUse | "AT" | inferred | model | “Die Gesellschaft hat ihren Sitz in Wien. / The corporate seat of the Company is in Vienna, Austria” (p. 1) |
| recommendedProduct | "flexco_incorporation" | inferred | model | “GESELLSCHAFTSVERTRAG” (p. 1) |
| participant | "Elizabeth Anne Midgley" | inferred | model | “Elizabeth Anne Midgley” (p. 2) |
| participantAmbiguity | "Sophie Gruber" | inferred | model | “Sophie Gruber” (p. 2) |
| billingAddress | "14 Finsbury Square, London EC2A 1HP, United Kingdom" | inferred | model | “residing at 14 Finsbury Square, London EC2A 1HP, United Kingdom” (p. 1) |
| hardCopy | false | inferred | rules |  |

The model on the country of use: “The company is seated in Vienna, Austria, and the place of jurisdiction is Vienna, so the deed will be used before Austrian authorities.”

## Sofia Rossi

One letter for a Spanish bank and the Italian tax office. 7 quotes found in the documents, 0 removed; added by the rule-based reader: hardCopy, apostille. Full reading: [sofia.json](sofia.json).

| Fact | Value | Status | Read by | First quote |
|---|---|---|---|---|
| countryOfUse | "ES" | conflict | model | “which will be filed with the Spanish bank at its branch in Madrid, Spain” (p. 1) |
| recommendedProduct | "signature_notarisation" | inferred | model | “I, Sofia Rossi, born on 21 June 1984, residing at Via Torino 15, 20123 Milano, Italy, hereby authorise my accountant, Mr. Luca Bianchi, to act for me in the following matters” (p. 1) |
| participant | "Sofia Rossi" | inferred | model | “I, Sofia Rossi, born on 21 June 1984, residing at Via Torino 15, 20123 Milano, Italy, hereby authorise my accountant, Mr. Luca Bianchi, to act for me in the following matters” (p. 1) |
| participantEmail | "sofia.rossi@example.com" | inferred | model | “Email: sofia.rossi@example.com” (p. 1) |
| participantPhone | "+390255501234" | inferred | model | “Phone: +39 02 5550 1234” (p. 1) |
| billingAddress | "Via Torino 15, 20123 Milano, Italy" | inferred | model | “residing at Via Torino 15, 20123 Milano, Italy” (p. 1) |
| apostille | false | needs_review | rules |  |
| hardCopy | false | inferred | rules |  |

The model on the country of use: “The letter says the account forms will be filed with a Spanish bank in Madrid, but it also says the letter will be presented to the Italian tax authorities. Please confirm which country will receive the notarised document.”

## Noah Chen

An affidavit that never says where it will be used. 6 quotes found in the documents, 0 removed; added by the rule-based reader: hardCopy, apostille. Full reading: [noah.json](noah.json).

| Fact | Value | Status | Read by | First quote |
|---|---|---|---|---|
| countryOfUse | "" | missing | model | “I make this affidavit so that it can be presented to the authority that asks me for proof of my civil status” (p. 1) |
| recommendedProduct | "signature_notarisation" | inferred | model | “Sworn before me on ___ __________ 2026” (p. 1) |
| participant | "Noah Chen" | inferred | model | “I, Noah Chen, born on 2 February 1992” (p. 1) |
| participantEmail | "noah.chen@example.com" | inferred | model | “Email: noah.chen@example.com” (p. 1) |
| participantPhone | "+14165550199" | inferred | model | “Phone: +1 416 555 0199” (p. 1) |
| billingAddress | "88 Harbour Street, Toronto, ON M5J 2G2, Canada" | inferred | model | “residing at 88 Harbour Street, Toronto, ON M5J 2G2, Canada” (p. 1) |
| apostille | false | inferred | rules |  |
| hardCopy | false | inferred | rules |  |

The model on the country of use: “The affidavit does not name the country whose authority will receive it, so I cannot determine the country of use. Please tell me where this document will be used.”

## Kenji Tanaka

An NIE power of attorney from Tokyo, without its data form. 6 quotes found in the documents, 0 removed; added by the rule-based reader: shippingAddress, hardCopy, apostille. Full reading: [kenji.json](kenji.json).

| Fact | Value | Status | Read by | First quote |
|---|---|---|---|---|
| countryOfUse | "ES" | inferred | model | “before the Spanish tax authorities and the Directorate General of Police” (p. 1) |
| recommendedProduct | "nie_number_application" | inferred | model | “apply for and obtain a Foreign Identity Number (“NIE”)” (p. 1) |
| requiredCompanionDocument | "nie_personal_data" | missing | model, no quote |  |
| participant | "Kenji Tanaka" | inferred | model | “Kenji Tanaka, of legal age, of Japanese nationality” (p. 1) |
| participantEmail | "kenji.tanaka@example.com" | inferred | model | “Email: kenji.tanaka@example.com” (p. 1) |
| participantPhone | "+81355500182" | inferred | model | “Phone: +81 3 5550 0182” (p. 1) |
| billingAddress | "2-1 Marunouchi, Chiyoda-ku, Tokyo 100-0005, Japan" | inferred | model | “with domicile at 2-1 Marunouchi, Chiyoda-ku, Tokyo 100-0005, Japan” (p. 1) |
| shippingAddress | "Calle Colón 10, 46004 Valencia, Spain" | needs_review | rules | “Calle Colón 10, 46004 Valencia, Spain” (p. 1) |
| apostille | true | inferred | rules |  |
| hardCopy | true | needs_review | rules |  |

The model on the country of use: “The power of attorney is to be used before Spanish authorities to obtain an NIE, so Spain is the country of use.”

## Amara Okafor

A specimen signature for the commercial register in Berlin. 8 quotes found in the documents, 0 removed. Full reading: [amara.json](amara.json).

| Fact | Value | Status | Read by | First quote |
|---|---|---|---|---|
| countryOfUse | "DE" | inferred | model | “This declaration is intended for use in Germany and will be filed with the commercial register (Handelsregister) of the local court of Berlin” (p. 1) |
| recommendedProduct | "signature_notarisation" | inferred | model | “I hereby provide my specimen signature and declare that no circumstances prevent my appointment under the applicable company law” (p. 1) |
| participant | "Amara Okafor" | inferred | model | “I, Amara Okafor, born on 9 November 1988” (p. 1) |
| participantEmail | "amara.okafor@example.com" | inferred | model | “Email: amara.okafor@example.com” (p. 1) |
| participantPhone | "+31205550142" | inferred | model | “Phone: +31 20 555 0142” (p. 1) |
| billingAddress | "Prinsengracht 263, 1016 GV Amsterdam, Netherlands" | inferred | model | “residing at Prinsengracht 263, 1016 GV Amsterdam, Netherlands” (p. 1) |
| apostille | false | inferred | model | “no apostille is required” (p. 1) |
| hardCopy | false | inferred | model | “a digital copy is sufficient” (p. 1) |

The model on the country of use: “The declaration states it is intended for use in Germany and will be filed with the Berlin commercial register.”
