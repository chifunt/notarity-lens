/**
 * Source of the demo documents.
 *
 * Every document here is fictional and written for this project. They are
 * modelled on the kinds of paperwork people bring to a remote notary and are
 * deliberately written the way such documents really read: no "country of
 * use" label, several countries on one page, facts scattered across clauses.
 */

export type SampleDocument = {
  /** Folder under apps/web/public/samples. */
  sample: string;
  filename: string;
  title: string;
  /** Body HTML. Page breaks: <div class="break"></div>. */
  html: string;
};

const signature = (name: string, extra = "") => `
  <div class="sign">
    <p>____________________________________</p>
    <p>${name}</p>
    ${extra}
  </div>`;

export const sampleDocuments: SampleDocument[] = [
  // -------------------------------------------------------------------------
  {
    sample: "joshua",
    filename: "nie-power-of-attorney-joshua-timms.pdf",
    title: "Power of Attorney",
    html: `
      <h1>POWER OF ATTORNEY</h1>
      <p class="meta">In ____________, on ______ 2026.</p>
      <p>Before me, Mr/Ms. _____________________, Notary Public of ____________.</p>
      <h2>Appears</h2>
      <p>Joshua Timms, of legal age, of American nationality, unmarried, with domicile at
      350 5th Avenue, New York, NY 10118, USA, and with passport number US-847291034, in force
      (hereinafter, the “Grantor”).</p>
      <p>I, Notary Public, state that the Grantor, whose signature is executed in this document,
      has the necessary legal capacity to grant this power of attorney
      (hereinafter, the “Power of Attorney”).</p>
      <h2>In favour of</h2>
      <p>Ms. María García López, of legal age, of Spanish nationality, with Spanish national identity
      card number 12.345.678-A, in force, with address at Carrer de Mallorca 401, 08013 Barcelona,
      Spain (hereinafter, the “Representative”).</p>
      <h2>Powers</h2>
      <p>The Representative may, on behalf of the Grantor and with the same effect as his own signature:</p>
      <ol type="a">
        <li>Carry out any action that the Representative deems necessary or appropriate in relation to
        obtaining a Foreign Identity Number (“NIE”) on behalf of the Grantor before the Spanish tax
        authorities, including the preparation and presentation of the documents required for the
        application.</li>
        <li>Appear before the Directorate General of Police for the purpose of requesting, on behalf of
        the Grantor, the assignment of an NIE under the regulations on the rights and freedoms of
        foreigners in Spain, and collect the NIE certificate once it has been assigned, paying any
        fees or taxes on his behalf.</li>
        <li>Sign as many documents and records as are necessary for these purposes.</li>
      </ol>
      <div class="break"></div>
      <h2>Scope</h2>
      <p>In case of doubt, the scope of this Power of Attorney shall be construed broadly. The
      Representative is authorised to substitute this Power of Attorney in favour of another person.</p>
      <p>This Power of Attorney is executed as a public deed and becomes effective as of the date
      indicated in the heading. In the event of discrepancies between the Spanish translation and
      this English version, the Spanish version shall prevail.</p>
      <p class="note">[Legalisation of the Notary's signature by means of an “Apostille” under The Hague
      Convention of October 5, 1961]</p>
      <p>In agreement with the above,</p>
      ${signature("Joshua Timms", "<p>[Notary Signature]</p>")}
    `,
  },
  {
    sample: "joshua",
    filename: "nie-personal-details-joshua-timms.pdf",
    title: "Datos del extranjero",
    html: `
      <h1>SOLICITUD DE NÚMERO DE IDENTIDAD DE EXTRANJERO</h1>
      <h2>1) DATOS DEL EXTRANJERO/A</h2>
      <ul class="form">
        <li>Pasaporte: US-847291034</li>
        <li>1er Apellido: Timms</li>
        <li>2º Apellido:</li>
        <li>Nombre: Joshua</li>
        <li>Sexo (X / H / M): H</li>
        <li>Fecha de nacimiento (DD/MM/AAAA): 14/03/1991</li>
        <li>Lugar de nacimiento: New York</li>
        <li>País: Estados Unidos</li>
        <li>Nacionalidad: Estadounidense</li>
        <li>Estado civil (S / C / V / D / Sp): S</li>
        <li>Domicilio de residencia: 350 5th Avenue</li>
        <li>Localidad: New York</li>
        <li>C.P.: 10118</li>
        <li>Provincia: New York (NY)</li>
        <li>Teléfono móvil: +12125550174</li>
        <li>E-mail: joshua.timms@example.com</li>
      </ul>
      <h2>2) MOTIVO DE LA SOLICITUD</h2>
      <ul class="form">
        <li>[ ] Apertura de cuenta bancaria</li>
        <li>[ ] Compra de bienes raíces</li>
        <li>[X] Empleado por un empleador español</li>
        <li>[ ] Iniciar un negocio</li>
      </ul>
    `,
  },
  // -------------------------------------------------------------------------
  {
    sample: "robert",
    filename: "special-power-of-attorney-robert-stevens.pdf",
    title: "Special Power of Attorney",
    html: `
      <h1>SPECIAL POWER OF ATTORNEY</h1>
      <h2>1. THE PARTIES</h2>
      <h3>THE PRINCIPAL</h3>
      <p>Robert Stevens, born on May 15, 1980, holder of Passport No. LT01234567, residing at
      Savanorių pr. 120, Kaunas, 44148, Kauno apskr., Lithuania (the "Principal"). The Principal acts
      in his capacity as a shareholder of Baltic Tech Solutions UAB, a company incorporated under the
      laws of Lithuania.</p>
      <h3>THE AGENT</h3>
      <p>Elena Petrova, born on October 22, 1995, holder of Lithuanian ID Card No. LT09876543, residing
      at Šeškinės g. 30, Vilnius, 07156, Vilniaus apskr., Lithuania (the "Agent").</p>
      <h2>2. GRANT OF POWER</h2>
      <p>The Principal hereby grants to the Agent a special power of attorney to represent the Principal
      in all matters concerning his shareholding in Baltic Tech Solutions UAB, specifically:</p>
      <ul>
        <li>to attend and represent the Principal at the Extraordinary Shareholders' Meeting of Baltic
        Tech Solutions UAB, scheduled to be held on January 20, 2027, in Vilnius, Lithuania;</li>
        <li>to exercise all voting rights attached to the Principal's shares on every item of the agenda;</li>
        <li>to sign the minutes of the meeting, the attendance list and any corporate document required
        to give effect to the resolutions passed.</li>
      </ul>
      <h2>3. DURATION</h2>
      <p>This Power of Attorney is granted on a temporary basis. It is valid from the date of notarisation
      until January 31, 2027, after which it expires automatically.</p>
      ${signature("Robert Stevens")}
    `,
  },
  // -------------------------------------------------------------------------
  {
    sample: "elizabeth",
    filename: "gesellschaftsvertrag-midgley-tech-eu-flexco.pdf",
    title: "Gesellschaftsvertrag",
    html: `
      <h1>GESELLSCHAFTSVERTRAG<br/><span class="sub">ARTICLES OF ASSOCIATION</span></h1>
      <p class="note">Der deutschsprachige Text ist verbindlich. The English translation is provided for
      convenience only.</p>
      <h2>1. Firma und Sitz / Company name and corporate seat</h2>
      <p>1.1 Die Firma der Gesellschaft lautet „Midgley Tech EU FlexCo“. / The registered name of the company
      is "Midgley Tech EU FlexCo" (the "Company").</p>
      <p>1.2 Die Gesellschaft hat ihren Sitz in Wien. / The corporate seat of the Company is in Vienna, Austria.</p>
      <h2>2. Gegenstand / Business purpose</h2>
      <p>2.1 Development and distribution of B2B software-as-a-service products and the provision of IT
      services for European markets.</p>
      <h2>3. Stammkapital / Share capital</h2>
      <p>3.1 The share capital of the Company amounts to EUR 10,000 (Euro ten thousand).</p>
      <p>3.2 The shareholders assume the following shares:</p>
      <p>3.2.1 Elizabeth Anne Midgley, born on 12 March 1986, British citizen, residing at 14 Finsbury
      Square, London EC2A 1HP, United Kingdom: EUR 7,000.</p>
      <p>3.2.2 Sophie Gruber, born on 3 July 1990, Austrian citizen, residing at Mariahilfer Straße 88,
      1070 Wien, Austria: EUR 3,000.</p>
      <h2>4. Geschäftsführung / Management</h2>
      <p>4.1 The Company has one or more managing directors appointed by the shareholders. The first
      managing director is Elizabeth Anne Midgley.</p>
      <div class="break"></div>
      <h2>5. Gesellschafterbeschlüsse / Shareholder resolutions</h2>
      <p>5.1 Shareholders' resolutions are passed by a simple majority of the votes cast. Amendments to
      these Articles of Association require a majority of 75% of all votes.</p>
      <h2>6. Schlussbestimmungen / Final provisions</h2>
      <p>6.1 To the extent these Articles of Association contain no provision, the GmbH Act and the
      FlexKapGG apply.</p>
      <p>6.2 Gerichtsstand ist Wien. / The place of jurisdiction is Vienna.</p>
      <h2>Unterschriften / Signatures</h2>
      <p>Wien, am ___ __________ 2026</p>
      ${signature("Elizabeth Anne Midgley")}
      ${signature("Sophie Gruber", "<p>[Notarunterschrift / Notary Signature]</p>")}
    `,
  },
  // -------------------------------------------------------------------------
  {
    sample: "amara",
    filename: "signature-specimen-amara-okafor.pdf",
    title: "Specimen Signature",
    html: `
      <h1>SPECIMEN SIGNATURE AND DECLARATION OF A MANAGING DIRECTOR</h1>
      <p>I, Amara Okafor, born on 9 November 1988, residing at Prinsengracht 263, 1016 GV Amsterdam,
      Netherlands, have been appointed managing director of Okafor Logistics GmbH.</p>
      <p>For the purpose of the company's registration I hereby provide my specimen signature and
      declare that no circumstances prevent my appointment under the applicable company law.</p>
      <p>This declaration is intended for use in Germany and will be filed with the commercial register
      (Handelsregister) of the local court of Berlin.</p>
      <p>The commercial register accepts electronically certified documents: a digital copy is
      sufficient and no apostille is required.</p>
      <h2>Contact</h2>
      <ul class="form">
        <li>Email: amara.okafor@example.com</li>
        <li>Phone: +31 20 555 0142</li>
      </ul>
      <p>Amsterdam, ___ __________ 2026</p>
      ${signature("Amara Okafor")}
    `,
  },
  // -------------------------------------------------------------------------
  {
    sample: "noah",
    filename: "affidavit-of-single-status-noah-chen.pdf",
    title: "Affidavit of Single Status",
    html: `
      <h1>AFFIDAVIT OF SINGLE STATUS</h1>
      <p>I, Noah Chen, born on 2 February 1992, residing at 88 Harbour Street, Toronto, ON M5J 2G2,
      Canada, make oath and say as follows:</p>
      <ol>
        <li>I am a Canadian citizen and the holder of passport number HK482913.</li>
        <li>I have never been married and I am not a party to any registered partnership.</li>
        <li>To the best of my knowledge there is no legal impediment to my marriage.</li>
        <li>I make this affidavit so that it can be presented to the authority that asks me for proof
        of my civil status.</li>
      </ol>
      <h2>Contact</h2>
      <ul class="form">
        <li>Email: noah.chen@example.com</li>
        <li>Phone: +1 416 555 0199</li>
      </ul>
      <p>Sworn before me on ___ __________ 2026.</p>
      ${signature("Noah Chen", "<p>[Notary Signature]</p>")}
    `,
  },
  // -------------------------------------------------------------------------
  {
    sample: "sofia",
    filename: "authorisation-letter-sofia-rossi.pdf",
    title: "Letter of Authorisation",
    html: `
      <h1>LETTER OF AUTHORISATION</h1>
      <p>I, Sofia Rossi, born on 21 June 1984, residing at Via Torino 15, 20123 Milano, Italy, hereby
      authorise my accountant, Mr. Luca Bianchi, to act for me in the following matters.</p>
      <h2>1. Bank account</h2>
      <p>To open and operate an account in my name with Banco Mediterráneo S.A., and to sign the account
      opening forms, which will be filed with the Spanish bank at its branch in Madrid, Spain.</p>
      <h2>2. Tax filing</h2>
      <p>To declare the income from that account on my behalf and to present this letter before the
      Italian tax authorities as proof of his authority.</p>
      <h2>3. Duration</h2>
      <p>This authorisation remains valid for twelve months from the date of signature.</p>
      <h2>Contact</h2>
      <ul class="form">
        <li>Email: sofia.rossi@example.com</li>
        <li>Phone: +39 02 5550 1234</li>
      </ul>
      <p>Milano, ___ __________ 2026</p>
      ${signature("Sofia Rossi")}
    `,
  },
  // -------------------------------------------------------------------------
  {
    sample: "kenji",
    filename: "nie-power-of-attorney-kenji-tanaka.pdf",
    title: "Power of Attorney",
    html: `
      <h1>POWER OF ATTORNEY</h1>
      <h2>Appears</h2>
      <p>Kenji Tanaka, of legal age, of Japanese nationality, with domicile at 2-1 Marunouchi,
      Chiyoda-ku, Tokyo 100-0005, Japan, and with passport number TK5521904, in force
      (hereinafter, the “Grantor”).</p>
      <h2>In favour of</h2>
      <p>Ms. Lucía Navarro Ruiz, of legal age, lawyer, with address at Calle Colón 10, 46004 Valencia,
      Spain (hereinafter, the “Representative”).</p>
      <h2>Powers</h2>
      <p>The Representative may apply for and obtain a Foreign Identity Number (“NIE”) for the Grantor
      before the Spanish tax authorities and the Directorate General of Police, in connection with the
      Grantor's purchase of a property in Spain, and sign every document required for that purpose.</p>
      <h2>Contact details of the Grantor</h2>
      <ul class="form">
        <li>Email: kenji.tanaka@example.com</li>
        <li>Phone: +81 3 5550 0182</li>
      </ul>
      <p>In agreement with the above,</p>
      ${signature("Kenji Tanaka", "<p>[Notary Signature]</p>")}
    `,
  },
];
