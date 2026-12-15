/* s3.4.095: Translate face to face on one phone, typed messages, one conversation per pair.
   key -> [en, fr, de, es, nl, ru, it, pt, el, pl, ar]. "add" keys go after "translate.end"; "replace" rewrites the privacy line in every language. */
"use strict";
module.exports = {
  replace: {
    "pg.privacy.translateBetaData": [
      "Translate (beta): your speech or typed message is sent to Google Gemini to be transcribed and translated. Speech is never stored. In Phone to phone and Meeting rooms, FLOQR keeps your first name, the language you hear and the text of what is said or typed for 24 hours, then deletes it, along with any room invites. In Face to face and Share earbuds, nothing is kept. People who join a room see only what is said after they join.",
      "Translate (bêta) : votre voix ou votre message écrit est envoyé à Google Gemini pour être transcrit et traduit. La voix n’est jamais conservée. Dans les modes Téléphone à téléphone et Salle de réunion, FLOQR conserve votre prénom, la langue que vous écoutez et le texte de ce qui est dit ou écrit pendant 24 heures, puis le supprime, avec les invitations au salon. Dans Face à face et Écouteurs partagés, rien n’est conservé. Les personnes qui rejoignent un salon ne voient que ce qui est dit après leur arrivée.",
      "Translate (Beta): Ihre Sprache oder getippte Nachricht wird zur Transkription und Übersetzung an Google Gemini gesendet. Sprache wird nie gespeichert. In den Modi „Telefon zu Telefon“ und „Besprechungsraum“ speichert FLOQR Ihren Vornamen, die Sprache, die Sie hören, und den Text des Gesagten oder Getippten 24 Stunden lang und löscht ihn dann, zusammen mit Raumeinladungen. Bei „Von Angesicht zu Angesicht“ und „Ohrhörer teilen“ wird nichts gespeichert. Wer einem Raum beitritt, sieht nur, was danach gesagt wird.",
      "Translate (beta): tu voz o tu mensaje escrito se envía a Google Gemini para transcribirlo y traducirlo. La voz nunca se guarda. En los modos De teléfono a teléfono y Sala de reuniones, FLOQR guarda tu nombre, el idioma que escuchas y el texto de lo que se dice o se escribe durante 24 horas y después lo elimina, junto con las invitaciones a la sala. En Cara a cara y Compartir auriculares no se guarda nada. Quien se une a una sala solo ve lo que se dice después de unirse.",
      "Translate (bèta): je spraak of getypte bericht wordt naar Google Gemini gestuurd om te worden uitgeschreven en vertaald. Spraak wordt nooit opgeslagen. In Telefoon naar telefoon en Vergaderruimte bewaart FLOQR je voornaam, de taal die je hoort en de tekst van wat er gezegd of getypt wordt 24 uur lang en verwijdert die daarna, samen met uitnodigingen voor de ruimte. Bij Van aangezicht tot aangezicht en Oortjes delen wordt niets bewaard. Wie later binnenkomt, ziet alleen wat daarna wordt gezegd.",
      "Translate (бета): ваша речь или набранное сообщение отправляется в Google Gemini для расшифровки и перевода. Речь никогда не хранится. В режимах «Телефон к телефону» и «Комната для встреч» FLOQR хранит ваше имя, язык, на котором вы слушаете, и текст сказанного или набранного в течение 24 часов, а затем удаляет его вместе с приглашениями в комнату. В режимах «Лицом к лицу» и «Общие наушники» ничего не хранится. Присоединившиеся к комнате видят только то, что сказано после их прихода.",
      "Translate (beta): la tua voce o il messaggio scritto viene inviato a Google Gemini per essere trascritto e tradotto. La voce non viene mai conservata. Nelle modalità Da telefono a telefono e Sala riunioni, FLOQR conserva il tuo nome, la lingua che ascolti e il testo di ciò che viene detto o scritto per 24 ore, poi lo elimina insieme agli inviti alla stanza. In Faccia a faccia e Auricolari condivisi non viene conservato nulla. Chi entra in una stanza vede solo ciò che viene detto dopo il suo ingresso.",
      "Translate (beta): sua voz ou mensagem digitada é enviada ao Google Gemini para ser transcrita e traduzida. A voz nunca é armazenada. Nos modos Telefone a telefone e Sala de reunião, a FLOQR guarda seu primeiro nome, o idioma que você ouve e o texto do que é dito ou digitado por 24 horas e depois apaga tudo, junto com os convites para a sala. Em Cara a cara e Fones compartilhados, nada é guardado. Quem entra numa sala vê apenas o que é dito depois de entrar.",
      "Translate (beta): η φωνή ή το μήνυμα που πληκτρολογείτε αποστέλλεται στο Google Gemini για απομαγνητοφώνηση και μετάφραση. Η φωνή δεν αποθηκεύεται ποτέ. Στις λειτουργίες «Από τηλέφωνο σε τηλέφωνο» και «Αίθουσα συσκέψεων», το FLOQR κρατά το μικρό σας όνομα, τη γλώσσα που ακούτε και το κείμενο όσων λέγονται ή πληκτρολογούνται για 24 ώρες και μετά τα διαγράφει, μαζί με τις προσκλήσεις στην αίθουσα. Στις λειτουργίες «Πρόσωπο με πρόσωπο» και «Κοινά ακουστικά» δεν κρατείται τίποτα. Όσοι μπαίνουν σε μια αίθουσα βλέπουν μόνο ό,τι λέγεται μετά την είσοδό τους.",
      "Translate (beta): Twoja mowa lub wpisana wiadomość jest wysyłana do Google Gemini w celu transkrypcji i tłumaczenia. Mowa nigdy nie jest przechowywana. W trybach „Telefon do telefonu” i „Sala spotkań” FLOQR przechowuje Twoje imię, język, w którym słuchasz, oraz tekst wypowiedzi lub wpisanych wiadomości przez 24 godziny, a następnie je usuwa wraz z zaproszeniami do pokoju. W trybach „Twarzą w twarz” i „Wspólne słuchawki” nic nie jest przechowywane. Osoby, które dołączą do pokoju, widzą tylko to, co zostało powiedziane po ich dołączeniu.",
      "Translate (تجريبي): يُرسَل كلامك أو رسالتك المكتوبة إلى Google Gemini لتحويلها إلى نص وترجمتها. لا يُخزَّن الكلام أبدًا. في وضعي «من هاتف إلى هاتف» و«غرفة الاجتماعات» يحتفظ FLOQR باسمك الأول واللغة التي تستمع بها ونص ما يُقال أو يُكتب لمدة 24 ساعة ثم يحذفها، مع دعوات الغرفة. في «وجهًا لوجه» و«سماعات مشتركة» لا يُحفظ شيء. ومن ينضم إلى غرفة لا يرى إلا ما يُقال بعد انضمامه."
    ]
  },
  add: {
    "translate.modes.duo": ["Face to face", "Face à face", "Von Angesicht zu Angesicht", "Cara a cara", "Van aangezicht tot aangezicht", "Лицом к лицу", "Faccia a faccia", "Cara a cara", "Πρόσωπο με πρόσωπο", "Twarzą w twarz", "وجهًا لوجه"],
    "translate.modes.duoSub": [
      "2 people, 1 phone. Each picks a language, then taps their own mic.",
      "2 personnes, 1 téléphone. Chacun choisit une langue, puis touche son micro.",
      "2 Personen, 1 Handy. Jede Person wählt eine Sprache und tippt dann auf ihr Mikrofon.",
      "2 personas, 1 teléfono. Cada una elige un idioma y toca su micrófono.",
      "2 personen, 1 telefoon. Ieder kiest een taal en tikt op de eigen microfoon.",
      "2 человека, 1 телефон. Каждый выбирает язык и нажимает свой микрофон.",
      "2 persone, 1 telefono. Ognuna sceglie una lingua e tocca il proprio microfono.",
      "2 pessoas, 1 telefone. Cada uma escolhe um idioma e toca no próprio microfone.",
      "2 άτομα, 1 τηλέφωνο. Ο καθένας διαλέγει γλώσσα και πατά το δικό του μικρόφωνο.",
      "2 osoby, 1 telefon. Każda wybiera język i dotyka własnego mikrofonu.",
      "شخصان وهاتف واحد. يختار كل منكما لغة ثم يضغط على ميكروفونه."
    ],
    "translate.duo.lead": [
      "Pick a language for each of you. Tap your own mic, speak, and BOT DEE says it to the other person in their language.",
      "Choisissez une langue pour chacun. Touchez votre micro, parlez, et BOT DEE le dit à l’autre personne dans sa langue.",
      "Wählt für jeden eine Sprache. Tippe auf dein Mikrofon, sprich, und BOT DEE sagt es der anderen Person in ihrer Sprache.",
      "Elijan un idioma cada uno. Toca tu micrófono, habla y BOT DEE se lo dice a la otra persona en su idioma.",
      "Kies voor ieder een taal. Tik op je eigen microfoon, spreek, en BOT DEE zegt het tegen de ander in diens taal.",
      "Выберите язык для каждого. Нажмите свой микрофон и говорите — BOT DEE скажет это собеседнику на его языке.",
      "Scegliete una lingua a testa. Tocca il tuo microfono, parla e BOT DEE lo dice all’altra persona nella sua lingua.",
      "Escolham um idioma cada um. Toque no seu microfone, fale e o BOT DEE diz à outra pessoa no idioma dela.",
      "Διαλέξτε γλώσσα ο καθένας. Πατήστε το μικρόφωνό σας, μιλήστε και το BOT DEE το λέει στον άλλον στη γλώσσα του.",
      "Wybierzcie po języku. Dotknij swojego mikrofonu, mów, a BOT DEE powie to drugiej osobie w jej języku.",
      "اختر كل منكما لغة. اضغط على ميكروفونك وتحدث، وسيقول BOT DEE ذلك للشخص الآخر بلغته."
    ],
    "translate.duo.one": ["Speaker 1", "Interlocuteur 1", "Sprecher 1", "Hablante 1", "Spreker 1", "Говорящий 1", "Parlante 1", "Falante 1", "Ομιλητής 1", "Mówca 1", "المتحدث 1"],
    "translate.duo.two": ["Speaker 2", "Interlocuteur 2", "Sprecher 2", "Hablante 2", "Spreker 2", "Говорящий 2", "Parlante 2", "Falante 2", "Ομιλητής 2", "Mówca 2", "المتحدث 2"],
    "translate.duo.start": ["Start", "Commencer", "Starten", "Empezar", "Starten", "Начать", "Inizia", "Começar", "Έναρξη", "Start", "ابدأ"],
    "translate.duo.micTap": ["Tap to talk", "Touchez pour parler", "Zum Sprechen tippen", "Toca para hablar", "Tik om te praten", "Нажмите, чтобы говорить", "Tocca per parlare", "Toque para falar", "Πατήστε για να μιλήσετε", "Dotknij, aby mówić", "اضغط للتحدث"],
    "translate.micHot": ["Mic is live", "Micro actif", "Mikrofon ist an", "Micrófono activo", "Microfoon staat aan", "Микрофон включён", "Microfono attivo", "Microfone ligado", "Το μικρόφωνο είναι ενεργό", "Mikrofon włączony", "الميكروفون يعمل"],
    "translate.duo.playing": ["BOT DEE is speaking", "BOT DEE parle", "BOT DEE spricht", "BOT DEE está hablando", "BOT DEE spreekt", "BOT DEE говорит", "BOT DEE sta parlando", "O BOT DEE está falando", "Το BOT DEE μιλά", "BOT DEE mówi", "BOT DEE يتحدث"],
    "translate.duo.sameLang": ["Pick two different languages.", "Choisissez deux langues différentes.", "Wähle zwei verschiedene Sprachen.", "Elijan dos idiomas distintos.", "Kies twee verschillende talen.", "Выберите два разных языка.", "Scegliete due lingue diverse.", "Escolham dois idiomas diferentes.", "Διαλέξτε δύο διαφορετικές γλώσσες.", "Wybierzcie dwa różne języki.", "اختر لغتين مختلفتين."],
    "translate.duo.gateTitle": ["Your conversation opens in a moment", "Votre conversation s’ouvre dans un instant", "Euer Gespräch öffnet sich gleich", "La conversación se abre en un momento", "Jullie gesprek opent zo", "Разговор откроется через мгновение", "La conversazione si apre tra un attimo", "A conversa abre em instantes", "Η συζήτηση ανοίγει σε λίγο", "Rozmowa otworzy się za chwilę", "ستبدأ المحادثة بعد لحظات"],
    "translate.text.placeholder": ["Type a message", "Écrivez un message", "Nachricht eingeben", "Escribe un mensaje", "Typ een bericht", "Введите сообщение", "Scrivi un messaggio", "Digite uma mensagem", "Γράψτε ένα μήνυμα", "Wpisz wiadomość", "اكتب رسالة"],
    "translate.text.send": ["Send message", "Envoyer le message", "Nachricht senden", "Enviar mensaje", "Bericht verzenden", "Отправить сообщение", "Invia messaggio", "Enviar mensagem", "Αποστολή μηνύματος", "Wyślij wiadomość", "إرسال الرسالة"],
    "translate.err.pairSession": [
      "You and this person already have a conversation open. Taking you back to it.",
      "Vous avez déjà une conversation ouverte avec cette personne. Nous vous y ramenons.",
      "Ihr habt bereits ein offenes Gespräch. Wir bringen dich dorthin zurück.",
      "Ya tienes una conversación abierta con esta persona. Te llevamos de vuelta.",
      "Jullie hebben al een gesprek open. We brengen je daarheen terug.",
      "У вас уже открыт разговор с этим человеком. Возвращаем вас в него.",
      "Hai già una conversazione aperta con questa persona. Ti ci riportiamo.",
      "Você já tem uma conversa aberta com esta pessoa. Vamos levar você de volta.",
      "Έχετε ήδη μια ανοιχτή συζήτηση με αυτό το άτομο. Σας επιστρέφουμε σε αυτήν.",
      "Masz już otwartą rozmowę z tą osobą. Przenosimy Cię do niej.",
      "لديك بالفعل محادثة مفتوحة مع هذا الشخص. سنعيدك إليها."
    ],
    "translate.err.textTooLong": ["That message is too long. Keep it under 500 characters.", "Ce message est trop long. Gardez-le sous 500 caractères.", "Die Nachricht ist zu lang. Maximal 500 Zeichen.", "Ese mensaje es demasiado largo. Máximo 500 caracteres.", "Dat bericht is te lang. Maximaal 500 tekens.", "Сообщение слишком длинное. Не более 500 символов.", "Il messaggio è troppo lungo. Massimo 500 caratteri.", "Essa mensagem é longa demais. Use até 500 caracteres.", "Το μήνυμα είναι πολύ μεγάλο. Έως 500 χαρακτήρες.", "Ta wiadomość jest za długa. Maksymalnie 500 znaków.", "الرسالة طويلة جدًا. الحد الأقصى 500 حرف."],
    "translate.idea.btn": ["BOT DEE ideas", "Idées de BOT DEE", "BOT-DEE-Ideen", "Ideas de BOT DEE", "Ideeën van BOT DEE", "Идеи BOT DEE", "Idee di BOT DEE", "Ideias do BOT DEE", "Ιδέες από το BOT DEE", "Pomysły BOT DEE", "أفكار من BOT DEE"],
    "translate.idea.says": ["BOT DEE (AI) says:", "BOT DEE (IA) dit :", "BOT DEE (KI) sagt:", "BOT DEE (IA) dice:", "BOT DEE (AI) zegt:", "BOT DEE (ИИ) говорит:", "BOT DEE (IA) dice:", "BOT DEE (IA) diz:", "Το BOT DEE (AI) λέει:", "BOT DEE (AI) mówi:", "يقول BOT DEE (ذكاء اصطناعي):"],
    "translate.idea.thinking": ["BOT DEE is thinking…", "BOT DEE réfléchit…", "BOT DEE überlegt…", "BOT DEE está pensando…", "BOT DEE denkt na…", "BOT DEE думает…", "BOT DEE sta pensando…", "O BOT DEE está pensando…", "Το BOT DEE σκέφτεται…", "BOT DEE myśli…", "BOT DEE يفكر…"],
    "translate.idea.empty": ["BOT DEE has no idea right now. Try again.", "BOT DEE n’a pas d’idée pour le moment. Réessayez.", "BOT DEE hat gerade keine Idee. Versuche es noch einmal.", "BOT DEE no tiene ninguna idea ahora. Inténtalo de nuevo.", "BOT DEE heeft nu geen idee. Probeer het opnieuw.", "У BOT DEE сейчас нет идей. Попробуйте ещё раз.", "BOT DEE non ha idee al momento. Riprova.", "O BOT DEE não tem ideias agora. Tente de novo.", "Το BOT DEE δεν έχει ιδέα αυτή τη στιγμή. Δοκιμάστε ξανά.", "BOT DEE nie ma teraz pomysłu. Spróbuj ponownie.", "ليست لدى BOT DEE فكرة الآن. حاول مرة أخرى."],
    "translate.idea.off": [
      "Turn on “BOT DEE in Translate chat” in My Privacy to get ideas from your public food choices and city.",
      "Activez « BOT DEE dans le chat Translate » dans Ma confidentialité pour recevoir des idées à partir de vos préférences culinaires publiques et de votre ville.",
      "Schalte „BOT DEE im Translate-Chat“ unter Meine Privatsphäre ein, um Ideen aus deinen öffentlichen Essensvorlieben und deiner Stadt zu bekommen.",
      "Activa «BOT DEE en el chat de Translate» en Mi privacidad para recibir ideas según tus preferencias de comida públicas y tu ciudad.",
      "Zet “BOT DEE in de Translate-chat” aan in Mijn privacy om ideeën te krijgen op basis van je openbare eetvoorkeuren en je stad.",
      "Включите «BOT DEE в чате Translate» в разделе «Моя конфиденциальность», чтобы получать идеи на основе ваших открытых предпочтений в еде и города.",
      "Attiva «BOT DEE nella chat di Translate» in La mia privacy per ricevere idee dai tuoi gusti alimentari pubblici e dalla tua città.",
      "Ative «BOT DEE no chat do Translate» em Minha privacidade para receber ideias com base nas suas preferências de comida públicas e na sua cidade.",
      "Ενεργοποιήστε το «BOT DEE στη συνομιλία Translate» στο Απόρρητό μου για ιδέες από τις δημόσιες προτιμήσεις φαγητού και την πόλη σας.",
      "Włącz „BOT DEE w czacie Translate” w Mojej prywatności, aby dostawać pomysły na podstawie Twoich publicznych preferencji jedzeniowych i miasta.",
      "فعّل «BOT DEE في دردشة Translate» في خصوصيتي لتحصل على أفكار من اختياراتك العامة للطعام ومدينتك."
    ],
    "translate.idea.nothing": ["Make your food choices or city public in My Privacy first.", "Rendez d’abord publics vos choix culinaires ou votre ville dans Ma confidentialité.", "Mache zuerst deine Essensvorlieben oder deine Stadt unter Meine Privatsphäre öffentlich.", "Primero haz públicas tus preferencias de comida o tu ciudad en Mi privacidad.", "Maak eerst je eetvoorkeuren of je stad openbaar in Mijn privacy.", "Сначала сделайте открытыми ваши предпочтения в еде или город в разделе «Моя конфиденциальность».", "Prima rendi pubblici i tuoi gusti alimentari o la tua città in La mia privacy.", "Primeiro torne públicas suas preferências de comida ou sua cidade em Minha privacidade.", "Κάντε πρώτα δημόσιες τις προτιμήσεις φαγητού ή την πόλη σας στο Απόρρητό μου.", "Najpierw upublicznij swoje preferencje jedzeniowe lub miasto w Mojej prywatności.", "اجعل اختياراتك للطعام أو مدينتك عامة أولاً في خصوصيتي."],
    "translate.idea.region": ["BOT DEE ideas aren't available in your region yet.", "Les idées de BOT DEE ne sont pas encore disponibles dans votre région.", "BOT-DEE-Ideen sind in deiner Region noch nicht verfügbar.", "Las ideas de BOT DEE aún no están disponibles en tu región.", "Ideeën van BOT DEE zijn in jouw regio nog niet beschikbaar.", "Идеи BOT DEE пока недоступны в вашем регионе.", "Le idee di BOT DEE non sono ancora disponibili nella tua regione.", "As ideias do BOT DEE ainda não estão disponíveis na sua região.", "Οι ιδέες του BOT DEE δεν είναι ακόμη διαθέσιμες στην περιοχή σας.", "Pomysły BOT DEE nie są jeszcze dostępne w Twoim regionie.", "أفكار BOT DEE غير متاحة في منطقتك بعد."],
    "translate.err.badText": ["Type a message first.", "Écrivez d’abord un message.", "Gib zuerst eine Nachricht ein.", "Escribe un mensaje primero.", "Typ eerst een bericht.", "Сначала введите сообщение.", "Scrivi prima un messaggio.", "Digite uma mensagem primeiro.", "Γράψτε πρώτα ένα μήνυμα.", "Najpierw wpisz wiadomość.", "اكتب رسالة أولاً."]
  }
};
