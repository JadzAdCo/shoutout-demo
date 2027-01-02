# CURRENT PACKAGE: FLOQR ShoutOut s3.7.018 (stable)

- s3.7.018: Mingl calls (off, for testing): two Mingl matches can call each other with sound or video from their private chat. The call is locked with a key only their two phones hold, and nothing is recorded.
- s3.7.017: Release Control shows one Stage for each feature: Off, Test, Beta or Production. The switch that sends beta icons to the beta version is now one line above the list, on the live site only.
- s3.7.016: While requests to see a patron's details are on, the older Master Admin pages show a FLOQR handle or an account ID instead of names, contact details and message text. Venue work and approvals stay as they are. It is off until Master Admin turns it on.
- s3.7.015: Before anyone at FLOQR looks at a patron's details, the patron is asked and says yes or no in My Profile, My Privacy. It is off until Master Admin turns it on. Features also have a Test stage, for Master Admins only.
- s3.7.014: One home page for live and beta: for people on the beta list, icons with the Beta label open the beta version, signed in with the same FLOQR account. It is off until Master Admin turns it on.
- s3.7.013: Mingl chats can be private: messages are locked on the two phones, FLOQR cannot read them, and only the patron can open the backup. It is off until Master Admin turns it on.
- s3.7.012: Mingl Chat can translate messages, share Ringl Codes and Direct Ringls, bring in BOT DEE when both people agree, and report a message. It is off until Master Admin turns it on. One emoji skin tone now applies everywhere.
- s3.7.011: Service members can find all patron help as well as their own service help in BOT DEE and on Search.
- s3.7.010: Master Admins can unlock SOS2FA with a passkey or security key instead of a texted or emailed code.
- s3.7.009: Taxi pickup address asks for the street number and name in one box, Street # & Name.
- s3.7.007: Crawls get more time and memory, and a crawl that is cut off is marked failed instead of running for ever.
- s3.7.006: Duplicate clubs, venues and events: a Duplicates page in Master Admin compares possible copies side by side, and a record marked duplicate is never brought back by a crawl or import.
- s3.7.005: BOT DEE name lookup works: the club scan was never exported to the chat server, so every name search failed before it ran (Issue 15).
- s3.7.004: Place SMARTview backup: a Master Admin action writes a dated JSON backup to a private Azure container, deleted after 90 days.
- s3.7.003: BOT DEE name lookup reports counts only (owner diagnostics with ?diag=1) so a missed match can be traced.
- s3.7.002: Place SMARTview records can hold typed lists (things, security, commute kinds, venues with type and address), and a place save is refused if someone saved it first.
- s3.7.001: Master Admin can compare the page's ad counts with the server's, by day. Switched off for now.
- s3.6.100: FLOQR's server can choose ads and count each view and click once. Switched off for now.
- s3.6.099: BOT DEE finds a club by the name patrons use (Decades) even when the club record holds only its id, and offers its SMARTview card.
- s3.6.096: Master Admin → Ads → Switches stops every ad, the ads in one place, or event tracking, and keeps a log of each change.
- s3.6.090: BOT DEE searches public venues and eligible people for a typed name first, and asks Want to see the SMARTview card for it, instead of guessing.
- s3.6.089: A trip to Europe leaves no mark on a member's account: FLOQR asks there before it counts anything, and the rule of their confirmed country applies again once they are back.
- s3.6.087: The free ShoutOut page and the staff approval page open properly. Free ShoutOuts are still switched off.
- s3.6.081: BOT DEE names the city of the card it shows (Washington DC after Milan), and a new city card no longer takes an earlier city's background or tags.
- s3.6.079: Free ShoutOuts at bars, server side: one an hour with the code on the screen, checked before they play. Switched off for now.
- s3.6.078: On a European connection, FLOQR asks before it counts anything, also for members who live in the US. Visitors can stop counting on their device from the privacy page.
- s3.6.076: Feature screens share one header: Back on the left, the feature icon and name centred, one action on the right, no big logo and no Beta pill.
- s3.6.074: BOT DEE says the time with its time zone, for example 1:34 AM EST, in chat and by voice.
- s3.6.071: The venue card has VIP ReserV, VIP Pass and Guest List tabs with chat and open-screen actions, and a Photos tab with a swipeable carousel of the club's public pictures.
- s3.6.069: The BOT DEE grounding check in Master Admin now runs, and BOT DEE restates what you typed while he was answering. Both server functions had been written but were never published.
- s3.6.068: BOT DEE city cards opened from a place-card request now show the saved Things to do, Security, Commute and Venues, and the saved backgrounds.
- s3.6.067: Every profile now has a required country of residence that the patron confirms. Event tracking through Twilio Segment, switched off: it follows that country's rule, and names, contact details and typed words are never sent.
- s3.6.064: First emails to clubs, promoters, organizers and DJs open in Outlook, ready to send from the FloqMedia address.
- s3.6.063: A patron with no profile picture sees one in-app reminder per browser session.
- s3.6.061: The venue card now shows the club logo, name and catch line, an Hours row, and tabs for Featured staff, Commute and DJs.
- s3.6.060: First emails to clubs, promoters, organizers and DJs open in the Master Admin's own mailbox, ready to send, with a privacy policy link.
- s3.6.059: Orders and receipts no longer hold the buyer's IP address: it stays 12 months in a locked log for card disputes. Replies to ShoutOut alerts name the ShoutOut by a short number.
- s3.6.056: Mini venue cards in the Ask panel open the Place SMARTview instead of ShoutOut.
- s3.6.055: ShoutOuts have an evidence log: who sent, changed or approved each one, what it said and when; IP addresses are kept only there, for 12 months.
- s3.6.053: Personalized ads need a yes unless the person confirmed they live in the US; opting out also stops age, gender and group targeting; patrons get the Inbox notice when a club manager approves their ShoutOut.
- s3.6.052: Display board records are smaller, and each board finds its venue with one direct lookup.
- s3.6.051: BOT DEE never assumes, he asks: how many guests, what to do when a table is too small, and which ShoutOut template. ShoutOuts started in the chat can be sent again.
- s3.6.050: The ad invoice page sends a signed-out visitor to the main FLOQR sign-in page and back to the invoice, instead of a Google-only button.
- s3.6.048: No hold clock on a paid pass, and the BOT DEE pass layer now has a Send to friends link into the Passes Vault.
- s3.6.046: BOT DEE answers about the founder only when the patron asks about our founder, so a passing "the founder" in their own sentence no longer triggers the bio.
- s3.6.042: BOT DEE understands booking dates in all 11 languages and never assumes one: he asks which night, or: Do you mean January 7, 2027? VIP tables and VIP Door Passes work the same way.
- s3.6.041: The paid Pass ready strip in BOT DEE now goes after 30 seconds and the pass appears on Search as a SMARTnotification with Open pass.
- s3.6.040: Master Admin → Features → BOT DEE → Test grounding: owner-only check of BOT DEE against a fixed question set; no pause between runs and no 14-day expiring count (owner decision).
- s3.6.039: A service member assigned a shift sees it on Search at once as a SMARTnotification with Approve and Decline, and a venue's unticked In-app, Email or Push choice now stops that message.
- s3.6.038: Opt-outs: a STOP reply now stops every text and WhatsApp from FloqR, event and offer messages go only to patrons who ticked that channel in My Privacy, and marketing emails and Inbox messages carry a way to stop.
- s3.6.037: Ask for a table on a date like January 7 without the year, and BOT DEE now checks first: Do you mean January 7, 2027?
- s3.6.036: BOT DEE voice and typed-chat queue functions are redeployed: the deploys for s3.6.031 and s3.6.032 were replaced in the queue by later merges.
- s3.6.035: BOT DEE keeps a copyable diagnostics log of the avatar and voice (open botdee.html?diag=1) so a mid-conversation avatar reset or a slow voice can be traced.
- s3.6.034: Translate now tells you when a message could not be translated, retries it once, and keeps a copyable diagnostics log (open translate.html?diag=1).
- s3.6.032: Typing while BOT DEE is still answering now works like speaking: it asks the patron to hold on, answers the first question, then recaps in its own words what was typed and asks if they still want an answer.
- s3.6.031: BOT DEE voice: if the patron speaks while it is still answering, it asks them to hold on, then recaps in its own words what they said and asks whether they still want an answer.
- s3.6.030: When BOT DEE cannot find an answer, it now says it is unsure what happened and asks the patron to try again or ask another way (11 languages).
- s3.6.028: BOT DEE now keeps your whole chat. Clr and New chat delete nothing: the full chat stays under Chats until you delete it.
- s3.6.027: Type Clr or Clear to BOT DEE to save the current chat and start a new one. He asks yes or no first; saved chats are under Chats.
- s3.6.025: BOT DEE current facts now expire only on a date the owner sets (or never); the fixed 90-day age limit is gone.
- s3.6.025: Owners can set an expiration date on each BOT DEE current fact; after it BOT DEE still answers but says the fact may be out of date.
- s3.6.024: BOT DEE works out the patron's local date on the server from the time zone only, dates each owner fact, reads the facts once at a time, and treats a web answer as real only if a search ran.
- s3.6.023: BOT DEE knows the patron's own date and time, answers web questions from the same owner-checked facts, keeps the last good facts when a read fails, and no longer shows web answers that have no sources.
- s3.6.022: Face to face and the other Translate screens say what went wrong (translation unavailable, could not be understood, slow, offline) in 11 languages, retry once on the server, and outline the speaker whose turn failed.
- s3.6.021: The draft legal documents now give one address for support, safety reports, accessibility help and authorities.
- s3.6.020: BOT DEE answers small talk like Oh God, how are your day? and a plain No to the founder offer, instead of a search card.
- s3.6.019: Public FLOQR email addresses are now hidden from simple address-collecting bots. You still see them and can tap them.
- s3.6.018: The Privacy Policy now names the company responsible for your data and the address for privacy questions.
- s3.6.017: Advertising invoices, the advertising terms and the draft Terms of Service now name the company behind FLOQR and its address.
- s3.6.016: FLOQR emails now come from floqr.app, and Master Admin can change the sender address and send a test email.
- s3.6.015: Opening an invoice link while signed out now shows how to sign in.
- s3.6.014: Every ad form now asks you to accept the terms before you pay, and payments for ads are not refunded, except where the law requires it. Every advertising payment, renewals included, now has an invoice you can open, and only the billed account can see it.
- s3.6.013: FLOQR advertising: read and accept the terms and the price before making ads. When it goes from free to paid, everyone who uses it gets a message with a link. Companies without an account can join by email.
- s3.6.012: Make an ad in Club Admin now reaches FLOQR: its server functions are live. Deploys now fail when a new function is left out.
- s3.6.011: Make an ad in Club Admin now submits, and it is free. Master Admin → Ad Management sets a monthly and a yearly price for the club advertising subscription; both start at $0.
- s3.6.011: Make an ad in Club Admin now submits. Master Admin → Ad Management sets the club ad price per 14-day run and the free ads each club gets once club ads are paid.
- s3.6.010: BOT DEE no longer treats chat like Happy holidays as ShoutOut text after an old draft, and asks Gemini once more before showing a search card.
- s3.6.009: Say please or ask again and BOT DEE retells the founder story, and the told-once rule no longer blocks tell me more.
- s3.6.008: BOT DEE answers Merry Christmas and other seasonal greetings warmly, in your own words, instead of showing a search card.
- s3.6.007: BOT DEE chat is now fully covered by export and delete, and the VIP Door Pass date follows the night you choose.
- s3.6.006: Fixed: My BOT DEE settings no longer appear blank and unresponsive under the Feature & Orders Status tab. They open from the My BOT DEE tab with your saved choices.
- s3.6.004: Club Admin has a Make an ad button: it drafts an ad from the club record, free during launch, and after FLOQR approves it the ad runs in Translate, ShoutOut and VIP reserV.
- s3.6.003: BOT DEE books VIP Door Passes in a conversation, and VIP reserV shows the offer only after you choose a club that sells it, with a link to copy.
- s3.6.002: Agreeing to text notifications no longer records consent to marketing texts, and the SMS notifications box in My Privacy now stays in step with it.
- s3.5.099: First emails to clubs, organizers, promoters and DJs now go out from FloqR through SendGrid when Master Admin presses Send, with a stop link.
- s3.5.098: The join code box in Translate is wider now, so the hint shows all six letters instead of being cut off.
- s3.5.097: Every Translate screen now has the same one-row header: Back on the left, the Translate icon and the screen name in the middle, and one action on the right. The big logo is gone.
- s3.5.096: Every pass and ticket is now deleted a set number of days after it expires (30 by default, set in Master Admin). A bought door pass keeps its check-in time with the payment record.
- s3.5.095: Clubs, organizers, promoters, DJs and photographers can update their own FloqR page with a form; Master Admin reviews each change and writes first messages.
- s3.5.094: Ask BOT DEE shows venue and people cards, asks better suggestions and opens ShoutOut; BOT DEE can find public profiles by music taste; main buttons have an outline instead of a solid fill.
- s3.5.093: Translate face to face: the voice comes back in the same call as the translation, BOT DEE is speaking shows only when sound starts, tapping a live mic sends what was said, and playback no longer hangs or plays silently when the iPhone audio is suspended.
- s3.5.093: Translate face to face: the translated voice now comes back in the same call as the translation, and BOT DEE is speaking shows only when the sound starts, not seconds before it.
- s3.5.092: A verified email of an account that signs in by mobile now sends the patron to mobile sign-in: last two digits shown, full number checked, then an SMS code. Three wrong tries lock it for 24 hours.
- s3.5.091: Verified email and mobile: a typed email or number is confirmed by an emailed link or a texted code before FLOQR uses it; My Profile blinks red while one is missing; Age Reviews also finds patrons by profile email, username or handle.
- s3.5.090: Passes Vault: VIP Table Pass, VIP Door Pass, Guest Pass and Event Ticket in one place, with status colours, claim codes and one send screen.
- s3.5.088: Place SMARTview cards show Top events and Venues tabs; new Master Admin > SMART > Events and venues page.
- s3.5.086: Release only: creates the four new age review callables on the live site. The s3.5.079 deploy updated existing functions but could not create new ones.
- s3.5.085: SMARTview Studio: the more-backgrounds picker is now a readable tick list.
- s3.5.084: The floating BOT DEE button is the FloqR wordmark alone, with no box, outline or fill in any theme; the logo is brighter in the Purple & White and Black & Dark Green themes.
- s3.5.083: The floating BOT DEE button shows the current FloqR script logo in the active theme instead of the old tiles symbol.
- s3.5.082: Club pages, Follow a Service, guest list and every other page show the current FloqR script logo in the active theme instead of the old tiles logo.
- s3.5.079: A patron blocked by the age check can ask FLOQR to review their age; Master Admin has an Age Reviews tab to reset or decline after FLOQR verifies the patron.
- s3.5.078: My Profile has a Your age setting wired to the same age check as Translate; the ad age range is now labelled as optional and for ads.
- s3.5.077: BOT DEE now tells the story of its founder only once per chat or day, so asking again gets a short line instead of a repeat.
- s3.5.075: Place SMARTview cards can rotate through several backgrounds, one picked at random each time (set in Master Admin > SMART > SMARTview Studio, Look).
- s3.5.074: AI Crawling no longer saves DJ booths, or a DJ name with the next words of the page attached, as DJ names.
- s3.5.073: Links in consent messages, admin mail and sign-in help now follow the site address, so they work on the live site today and move with it to floqr.app.
- s3.5.071: Table owners can send guest passes to FloqR friends, by SMS, WhatsApp or email, from the door pass page.
- s3.5.070: Place SMARTview cards get a Getting there (Commute) field, edited in Master Admin > SMART > SMARTview Studio.
- s3.5.068: BOT DEE places: Chinatown and Dupont removed, because they are neighbourhoods, not cities.
- s3.5.067: BOT DEE places: Bangkok and Phuket replace Thailand.
- s3.5.066: SMART portal polish: removed the beta mark from SMARTview Studio; Studio lists wrap long names cleanly, hide the new-place box on other types and use a dark scrollbar.
- s3.5.065: BOT DEE offers a Place SMARTview instead of showing one when a patron only mentions a city; Yes / No, thanks buttons, typed or spoken answers in all 11 languages.
- s3.5.064: AI Crawling waits for a crawl you start by hand to finish. Before, it showed Failed after 70 seconds while the crawl was still running.
- s3.5.061: AI Crawling saves only real DJ and artist names: page code, file names and sentence pieces are left out. Clubs and events that were deleted or switched off no longer show in main Search.
- s3.5.060: Searching a city, country or music style on main Search shows every matching club instead of the nearest four, and a club whose name is exactly what was typed comes first.
- s3.5.059: Master Admin tabs are tidier: a new SMART tab holds SMARTvisual Studio and SMARTview Studio, ShoutOut and Twilio / SendGrid now sit under Features (each with its own row of pages), and "Mgmt" is gone from every Master Admin tab and page name, in all 11 languages. Old links to these pages still open the right page.
- s3.5.058: Main Search finds imported clubs and events by name: live clubs and current events now load into Search by themselves, and the country, region and city lists include them.
- s3.5.057: Patrons can open FLOQR Studio again: an editable template card on Search now has Customize Background, which opens Design Background with AI (Gemini). Club rules and locked templates still apply.
- s3.5.056: BOT DEE Current facts in Master Admin → Features Mgmt → BOT DEE → Knowledge can be loaded and saved again: the two server functions behind it are now included in every full deploy.
- s3.5.055: AI Crawling is now the AI Mgmt Portal in Master Admin, with five areas and their own pages, plus a new Import to FloqR page: pick crawled clubs, venues and events one by one or by group and import them, with past events and duplicates left out. Event dates now read like dates (Sat, Dec 26 · 9:30 PM). BOT DEE knows today's date and answers current facts from a list the FloqR team keeps up to date.
- s3.5.054: FLOQR Studio Design Background with AI now makes a real background with Gemini (no text or logos, 20 a day per user) and Ask BOT DEE answers with Gemini over public venues, events and templates; both are on. Ask BOT DEE keeps no chat log.
- s3.5.053: AI features on by default: Gemini ranks venues on patron search, and Master Admin → AI Crawling → Rules → Gemini reads venue pages is on unless switched off; aiSearch and aiGenerateTemplateBackground moved to the firebase-functions v2 signature so they stop refusing signed-in users; an empty aiSearch answer falls back to local search.
- s3.5.052: SMARTview refresh: mini cards are label-free link buttons with a flashing arrow, a picture placeholder, the full name and City / State (People and Venue); the People card shows direct data (gender and City / State when shared, music, social media) instead of the SMARTsummary button; Age range waits on its own opt-in setting.
- s3.5.051: BOT DEE Outfits stage 2: BOT DEE now opens in the right outfit (pajamas at night, Christmas in season) and changes outfit during a voice chat, saying a short line first.
- s3.5.050: The Phone to phone page now holds You hear, Got a code and your open conversations.
- s3.5.049: The BOT DEE full-search link line count now counts Chinese, Japanese and Korean glyphs at double width.
- s3.5.048: AI Crawling: Gemini 3.8 Flash can read venue pages for email, phone, socials, DJs and promoters (off until switched on in Rules; every value checked against the page), and Fill missing with Gemini works again.
- s3.5.047: AI Crawling: event dates in the venue's local time, only current or future events in search, crawled events linked to their club page, phones in international format, no duplicate events, and the old-event cleanup now covers every event.
- s3.5.044: BOT DEE Outfits fixes from the Bugbot review: Save can no longer blank the avatar mapping, only approved Pidgin terms pick the African outfit, and an outfit that is switched off or unmapped is left at once.
- s3.5.043: BOT DEE Outfits: map eight outfits to Anam avatars (with pictures) in Master Admin; rules pick the outfit by hour, season and how the patron talks (stage 1, no change to live voice yet).
- s3.5.038: The Azure Static Web Apps workflow now runs only by hand until the cutover; nothing else calls Azure.
- s3.5.037: Translate: the logo row leaves the chat view; the full-search link follows the length of the search return.
- s3.5.036: Translate speaks and understands West African Pidgin (Naija, Ghana, Cameroon); BOT DEE gets a Pidgin lexicon skill, edited as a table on the Skills page.
- s3.5.035: Translate: no Beta pill, logo beside Back, language and join code at the top, empty Phone to phone rooms dropped after 5 minutes, long BOT DEE lines wrap.
- s3.5.034: Translate chat background: a replaced offer no longer leaves a stale pointer or a stale answer watch.
- s3.5.033: Translate chat: share a chat background (camera, this device or your FLOQR pictures); the others accept or reject it.
- s3.5.032: BOT DEE in the Translate chat now searches the internet and answers with a curated top-10 list or a natural answer.
- s3.5.031: Translate chat: edit your own message for 5 minutes and unsend it for 15 from a vertical menu beside your bubble; an unsent message vanishes for everyone.
- s3.5.030: Translate chat: stopping the voice now settles it and its time limit can no longer cancel a later message being read aloud.
- s3.5.029: Translate chat: the mic no longer goes quiet when the phone voice reading a message aloud never reports finished; the voice now has a time limit and turning the mic on starts clean.
- s3.5.028: Translate chat: a queued @Bot Dee question is asked in the room it was typed in and is dropped if you have left that room.
- s3.5.027: SOS2FA recovery code window extended 30 days, until 16 Jan 2027 (owner request).
- s3.5.026: Translate chat: @Bot Dee questions are no longer steered toward food, and a second @Bot Dee while the first is thinking now waits its turn.
- s3.5.025: Translate chat: BOT DEE’s answers now show to everyone in the room, and anyone can type @Bot Dee to ask it a question. The My Privacy wording says so and must be ticked again.
- s3.5.024: Translate chat: closing the keyboard no longer jumps the chat to the newest message a moment later.
- s3.5.023: Translate chat: the newest message stays in view when the keyboard opens and when a chat opens; Back no longer sits under the iPhone clock on the room screens.
- s3.5.022: Translate chat header on one axis: Back, centred Translate and mode icons, Settings and Close in one row; the language picker text is centred.
- s3.5.021: Translate chat: the dark page background shows again on iPhone (it came out white after the chat screen was pinned).
- s3.5.020: Translate chat: keeps the centred column on desktop and tablet; Hold to talk keeps recording if the finger slides off the mic.
- s3.5.019: Translate chat: the mic is an icon in the message bar next to Send (grey when off, green when on); the Hands-free / Hold to talk switch moved into the chat settings.
- s3.5.018: Translate: the chat header shows the Phone to phone icon (Meeting room icon in meetings) instead of the words.
- s3.5.017: Translate: on iPhone the chat screen is fixed to the screen, so opening the keyboard no longer pushes the chat and the message box off the top.
- s3.5.016: Translate: Resume and join links no longer hang on Opening your conversation on iPhone (audio start waits at most 1.2 s).
- s3.5.015: Fixes from review: cleanup workflow installs the Firebase CLI and re-checks each room before deleting (scheduled rooms get a grace period, join codes only removed if still this room's); chat history stays silent after a cached first load.
- s3.5.014: Translate: when you open or resume a chat, the messages already there are shown but not read aloud; only new ones are spoken.
- s3.5.013: New manual workflow Clean abandoned Translate rooms: deletes open rooms nobody joined, with their invite notifications (dry run first).
- s3.5.012: Translate: a reopen that fails no longer makes the next new conversation skip its ad.
- s3.5.011: Translate: reopening a conversation (Resume, reload) goes straight to the chat with no ad; the pinned chat layout respects iPhone notch and home bar and follows the keyboard.
- s3.5.010: Translate chat: Send can no longer send the same message twice while it is being translated (the box empties at once and Send waits).
- s3.5.009: Translate: Resume rows show who and when, the host sees what to do before a friend joins, the QR code is a tappable link, and join links ask you to sign in first.
- s3.5.008: Owner-requested: the SOS2FA recovery code works again until 17:00 UTC on 16 December 2026 (it still needs the recovery code, a listed Super Admin and the attempt limit).
- s3.5.007: The Mingl tile no longer shrinks to a sliver beside BOT DEE on the desktop main page.
- s3.5.006: Main page no longer opens Create your profile for a finished profile: it waits for the language save to settle before reading the profile.
- s3.5.004: Your own mobile no longer counts as another account, and a taken mobile keeps you signed in on the form; ?start=search no longer sticks after Back.
- s3.5.003: Cloud Usage: getCloudUsage is added to the full-deploy list (it was missing, so the page could not load data), and the Anam plan defaults now match the Explorer plan: 250 minutes, billing period ending on the 14th, $0.14 per extra minute.
- s3.5.002: Data Retention shows at a glance whether automatic deletion is on for every collection, and offers Turn on only when one is off.
- s3.5.001: Flexible ad sources: FloqMedia Ads fill every ad space first, Translate included; Google and Meta are switchable sources behind them. Master Admin shows the order. Ad view and click keys now expire by Firestore TTL.
- s3.4.100: Sign-in fix: a login that a Master Admin merge folded into a main account (for example the SMS number) now signs in to that main account instead of being refused. Adds a read-only sign-in diagnosis workflow.
- s3.4.099: BOT DEE ideas in the Translate chat: the translateBotDeeIdea function is now exported from functions/index.js so it deploys (the s3.4.097 button could not find it).
- s3.4.098: Deploys: a merge titled with only a subset tag such as [firebase-deploy-translate] now starts the deploy job (it used to be skipped), and a push to main no longer cancels a running deploy.
- s3.4.097: Translate: Face to face on one phone (own mic per person, hot-mic light, vibrating speaker), typed messages, one conversation per patron pair, and the 20 second ad before every session.
- s3.4.096: Translate review fixes (board R1): scheduling a room keeps invites already sent; deleting an account clears the person from rooms they were only invited to.
- s3.4.095: BOT DEE voice errors now record why (credits or quota, bad key, provider down, timeout) so a failing voice is easy to diagnose.
- s3.4.093: BOT DEE now knows Translate: what it is, how to start a Phone to phone chat, invite a friend and schedule, and how your data is handled.
- s3.4.092: Duplicate account detected. Know this person? Owner-confirmed account link: masked hint, type the full identifier, sign in to the other account, then link
- s3.4.088: My Privacy: new switch (off by default) lets BOT DEE use your own public food choices and city in a Translate chat; off for EU/UK until the EU AI endpoint is live.
- s3.4.086: Master Admin patron merge button asks for the reason again (it looked for the reason window on the card instead of the page)
- s3.4.083: Age Rules are now enforced: BOT DEE portraits and Translate use the patron's country, VIP reserV holds the venue's country (Master Admin → Legal & Retention → Age Rules).
- s3.4.082: Master Admin: Diagnostics, Cloud Usage shows Anam minutes against the plan and Gemini calls per feature
- s3.4.081: Temp demo accounts each get their own made-up US phone number instead of the shared SMS sink; fix script and manual workflow added
- s3.4.080: Master Admin patron account merge no longer needs SOS2FA; it keeps Super Admin sign-in, the reason prompt and the audit entry
- s3.4.079: BOT DEE face and patron camera share one tile size; the face and camera captions sit behind one ...more link
- s3.4.078: Profile Back no longer shows the Welcome sign-in card to a signed-in patron; duplicate patron profile cleanup script (dry run first)
- s3.4.072: Master Admin: the Patron accounts merge card opens the SOS2FA unlock box when locked, so a merge can be started from Reports > Duplicate Records
- s3.4.071: Patron Access: one switch per feature in Features Mgmt turns it off for patrons; Super Admin and beta testers granted that feature keep it; saving needs the loaded settings (replaces #202).
- s3.4.070: Master Admin: BOT DEE Gemini, Pronunciation, Knowledge, Skills and City tokens pages no longer show empty (a missing closing div hid them inside the Founder's Bio card).
- s3.4.069: Translate rooms reopen from SMARTnotifications with a Resume list and room bubbles match BOT DEE; Back no longer bounces patrons to Create your profile; profile page split into Required and Optional; no flash of the old logo.
- s3.4.068: BOT DEE: a general question no longer fills a docked ShoutOut draft or starts a VIP booking; Version Technical Details lists every grounding setting (PR #193 taken over).
- s3.4.067: Bug fixes from the /code-review pass on #228-#242: guest pass voiding, VIP and BOT DEE edge cases, pass page not-recognized text (PR #244 taken over).
- s3.4.066: Master Admin → Legal & Retention → Age Rules: set the minimum ages per country before each launch. Share earbuds is no longer marked Android in testing.
- s3.4.065: Translate: each person sees a 20 second house ad before the chat opens in a room (owner request). No data stored.
- s3.4.064: BOT DEE Skills: BOT DEE answers about FloqMedia, Jadz Holdings and SPAAVS from approved text, re-read from their websites every Monday; new skills and new text wait for approval in Master Admin → Features Mgmt → BOT DEE → Skills.
- s3.4.063: Translate room redesign: small QR button, one Invite a friend sheet (SMS US/Canada, WhatsApp with country code, Email, Mingl), ad slot, one status button (Getting ready, Click to Schedule), chat header with settings and an X.
- s3.4.062: Translate drops turns that are only another phone's speaker replaying your words; BOT DEE and Translate now say they are AI, with links to the AI disclosure and the Biometric Data Policy.
- s3.4.061: Legal: ten launch documents added as drafts (Terms, Community Guidelines, Biometric, AI disclosure, Cookies, Refunds, Accessibility, DMCA, DPA, Subprocessors), plus Download all and Upload all.
- s3.4.060: Translate: the room status shows the code and QR first; you can change the language you hear inside the room; people show by name, not an initial.
- s3.4.059: Search: when you have more than one SMARTnotification they become Mini cards that share the free space above the feature icons, with +N more when there are many.
- s3.4.058: Translate: a friend you invite now sees a short Ad and a 10-second countdown at bottom right, then a Let's Talk button that takes them into the room.
- s3.4.057: Translate rooms: the host sees a room status page and everyone moves to the chat when a friend joins, friends are found by search, a room can be scheduled (Search notification for the host and invited friends), text message and WhatsApp share buttons, and Hands-free / Hold to talk is one switch.
- s3.4.055: Si-nema ad slots can no longer skip steps: every slot needs at least one allowed brand category and a yes or no from the patron on selling it, description and tags are filled in by the Director when left blank, rendering refuses unfinished slots, and a sold slot keeps its opt-in.
- s3.4.054: BOT DEE can remember your friends' first names, but only after each friend agrees in their own language: they scan a QR code or open a link on your phone and confirm they are 18 or older, or say yes out loud. Only first names are kept, never faces or voices, for 12 months; a friend can withdraw at any time and the name is deleted at once.
- s3.4.053: Master Admin: card titles stay readable on phones. A long status label next to a title (like the DOOH test feed's app feed) no longer squeezes the title into a one-letter column; the label moves to its own line, and the app feed now says how many surfaces are on.
- s3.4.052: VIP reserV: Decades, Lima Twist, Aurelia and Shôko can switch to a Spatial Studio map. Tables with the same name keep their bookings, event-night prices carry over, and a switch that would drop a booked table is refused. BOT DEE now finds and books tables on maps a venue admin turned on.
- s3.4.051: VIP reserV maps from Spatial Studio: on the Club Admin page a venue admin draws each bookable section on the Spatial Studio draft, fills in its name, type, capacity, minimum spend, deposit and extra-guest fee (all required), confirms, and turns it on. VIP reserV then shows and prices that map. Turn off goes back to the previous map.
- s3.4.050: Publish to venue: a floor plan made in FloqMedia Spatial Studio can be sent to a FloqR venue as a draft. Master Admins pick any club, venue admins only their own venues. The draft waits on the venue admin page until sections, prices and capacity are added; guests keep seeing the current map.
- s3.4.049: Si-nema ad network, phase 1 (beta): businesses and ad-surface owners can list a paid stencil or creative for Si-nema movies in strict steps (nothing mandatory can be skipped), pay by Stripe, and FloqMedia reviews each listing before it can appear.
- s3.4.048: Spatial Studio stays signed in like FloqR: after you press Continue once on a device, Studio renews your sign-in quietly until you sign out. Attaching a guest draft still asks first, and Cancel forgets the choice.
- s3.4.047: Translate: scanning a room QR code, opening a share link or tapping a Mingl invite now opens a Join card with the code and your language, one tap to join, instead of the Translate start page.
- s3.4.046: Tell BOT DEE your feedback and he passes it to the FloqR team: he reads it back, sends it only when you say yes, and asks whether the team may contact you by email, phone, both or not at all. He also understands Gen Z and Gen Alpha slang in 11 languages and matches how you talk, without storing anything about it. FLOQR keeps a copy of sent feedback for 12 months, covered by Download My Data and account deletion.
- s3.4.045: Translate Share earbuds tells the two of you apart and ignores everyone else: both people agree, pick a language, say hello and take a photo, then bystanders, TV and music are skipped silently. The camera helps see whose lips are moving. Voice clips and photos stay on your phone for that conversation only and are never stored. Master Admin can switch voice or camera off under Legal & Retention, Translate Anchors.
- s3.4.044: BOT DEE knows himself and FloqR: ask him about himself, what he can do, what FloqR can do, what is new since you last asked, or what music he likes, in 11 languages by text or voice. The owner writes the words in Master Admin, Gemini corrects and translates them, and patrons only see the approved version. FLOQR keeps only when you last asked what is new, deleted 12 months later and covered by Download My Data and account deletion.
- s3.4.043: Sign-in no longer hangs when the address carries extra parts such as from=portal, embed=1 or returnTo. After sign-in you go straight back to the page you opened, and a page that keeps sending you back to sign-in stops after three tries.
- s3.4.042: Ad switches in Master Admin now confirm every save: the button greys out for 3 seconds and a Saved line appears beside it. Allowing Google ads in the app splash shows a Saved confirmation too.
- s3.4.041: FLOQR staff can test a Google Ad Manager ad slot in the app's venue search and ShoutOut splash. It is off until a Master Admin turns it on, patrons never see it, and Google's script loads only after the staff member allows it on their device.
- s3.4.040: Master Admin gets a DOOH test feed: set up a test screen in four required steps, ask a simulated out-of-home ad exchange for an ad the standard way (OpenRTB 2.6), confirm each play, and read the play log, before we connect a real exchange.
- s3.4.039: The FloqR Beta Test & Prerelease Agreement on the beta invite page is now shown in all 11 languages, with a notice in each language that the English text governs if a translation differs
- s3.4.038: Every patron, venue and admin page (including the new Legal and My AI portrait pages) now wears the shared site chrome and shows its labels, hints, help pop-ups and status lines in all 11 languages: Club Admin, SMS consent, translation policy, the BOT DEE and FloqCAST pop-outs and about 20 smaller pages are translated, older help names buttons in your language, the VIP reserV page no longer mixes languages, seven pages no longer show garbled characters, and links now point to floqr.app
- s3.4.037: Security fixes: WhatsApp sign-in errors show without a lookup of other numbers, guest passes show Revoked or Cancelled and Refunded and stop working, and only the host of a Translate room can see its join code.
- s3.4.036: BOT DEE goodbyes are more careful: it no longer ends a call on words like later or I'm done mid-sentence, voice goodbyes close the call properly, saved pronunciations are used in voice chats, and Translate rooms have a join-rate limit.
- s3.4.035: Master Admin gets a Legal & Retention tab: create, edit and publish policies and contracts (each published version kept for audit, live at legal.html), starting with a Data Retention and Deletion Policy draft; and set the receipt retention period, who approved it and counsel review (Review later), and turn on automatic deletion, without the Firebase console.
- s3.4.034: Privacy fixes for account deletion: receipts and ShoutOut status updates you keep are fully anonymized (no links back to your orders), the whole Inbox is processed, and Translate invites are always found.
- s3.4.033: Data governance for Translate: invites now expire with their room, Download My Data and account deletion now cover Translate rooms, what you said and your age check (and the export now includes your Inbox), privacy notice updated in 11 languages, record of processing and Translate ADR with Lucidchart data-flow diagram, and a standing GDPR rule for every storage decision, plus receipt tokenization on account deletion (receipts kept for tax without name, email, card digits or IP, for a retention period set in privacySettings/retention), ADR 0002 and a data-retention setup guide
- s3.4.032: BOT DEE says goodbye like a host: say bye, bye bye, I'm out or hang up in any language and he wishes you well, ends with bye now, unless you change your mind, and closes the call 4 seconds after he finishes if you stay quiet. He now says FloqR as Flocker, BOT DEE as bot-dee, FloqMedia and Don Banyong the right way, and you can tell him how to say your own name in My BOT DEE. Master Admin gets a Pronunciation page. BOT DEE also has a smoother, more relaxed personality: a charming VIP concierge who keeps spoken answers short
- s3.4.031: Translate beta review fixes: late joiners no longer see earlier room conversation, no missed translations from phone clock drift, ending a room can no longer cancel another room's join code, room create/join is rate-limited, and invites say plainly that audio is never recorded and room text is deleted after 24 hours
- s3.4.030: My AI portrait beta: upload a photo of yourself and BOT DEE makes a clean, photoreal portrait (plain background, even light) for your talking avatar; 18+, consent each time, Master Admin can set it as the BOT DEE Face still
- s3.4.029: Si-nema character step: cast consent and the ID check are asked at the time of use, and a reference set is built from the cast member's own photos
- s3.4.026: Translate (beta) is here for testers: a new Search tile opens three ways to talk across languages: Share earbuds (one phone, Left and Right earbud each hear their own language), Phone to phone (each on your own phone, join with a code or link) and Meeting room (up to 8 people, everyone picks the language they hear). Nothing you say is recorded. Also: a one-time age check (18+; only the age band is kept), invite Mingl friends into a Translate room, and the website is ready to move to Azure (docs/AZURE-MIGRATION.md)
- s3.4.025: BOT DEE chat has a new look: each speaker has one square corner, a cyan side bar and a small cyan wedge, bubbles reach closer to the screen edges, Back sits in the title row, status messages pop up briefly instead of taking space, and the message box starts as one line and grows as you type, in line with the mic and Send
- s3.4.024: Fix: BOT DEE now uses the owner's cloned voice and the camera button even when older Face beta settings still name another voice
- s3.4.023: The home page's live status lines, the door pass page, the Search help cards and the help pop-ups now show in all 11 FloqR languages instead of English, and a test fails if a new English line skips translation
- s3.4.022: BOT DEE now speaks in the owner's cloned voice whenever voice is on, with or without his face, and can see what your phone camera points at: ask him what you are holding and he takes one snapshot when you finish speaking (nothing is saved, and he never identifies people). If his voice cannot start, My BOT DEE lets you keep answers in the chat or use a backup voice. Voice now turns off after 1 minute of silence, with a warning at 30 seconds
- s3.4.021: Every page now follows your site language: Search/home, Pickup (with its live ride status), Privacy, Mingl Chat, the VIP reserV pages, the Help pop-up labels and the VIP guest-pass form are translated into all 11 FloqR languages
- s3.4.020: My Profile now shows in your site language: every label, placeholder, button and status message on the patron profile page is translated into all 11 FloqR languages (visitors routed to the Spanish site no longer see English on My Profile)
- s3.4.019: Master Admin Find patron (Beta & Testing) now finds patrons by name, part of a name, FLOQR handle or email, and lists every match to pick from
- s3.4.018: WhatsApp sign-in codes no longer say sent before WhatsApp delivers them: the screen waits for delivery, shows Code delivered when it lands, names the reason when WhatsApp or Twilio refuses it, and suggests Email sign-in when delivery is not confirmed
- s3.4.016: BOT DEE VIP reserV card stays with you while it is live: after a reload or a paused chat it comes back as the one-line Tap to open link until the 30-minute hold runs out (or, for a pass, the morning after the night; for an unfinished card, 30 minutes after your last change). When a hold runs out the card cancels it even if the card is closed
- s3.4.015: Door passes show their state with a colored label: Unused (green), Used (sky blue), Revoked (red) or Expired (purple), and expire the morning after their night; Club Admins and table owners can revoke a pass; table owners can send each guest their own pass by SMS, WhatsApp, email or link, carrying the owner name, night, table and QR
- s3.4.014: Room SMARTreservation card image: Venue Admins pick the card background in VIP reserV (main photo, logo, an image link, or none) and Master Admin sets the default for every venue in SMARTview Studio → Room; with nothing set, the card uses the venue main photo, then its logo
- s3.4.013: BOT DEE VIP reserV card: picking a night, area, table or party size no longer posts a chat bubble for each tap; BOT DEE posts one summary line (Venue · Night · Table · Party) once everything is set; Hold it stays inactive until night, table and party are chosen; switch the map between your section and the full floor plan
- s3.4.012: BOT DEE VIP reserV fixes: SMART card pop-outs are full-screen again (a lost CSS brace had dropped them under the message box); Room SMARTreservation cards keep the venue and night; no more pause message or extra mini cards while you reserve; the floor map and door pass (now with its QR) open inside BOT DEE; "Aurelius" finds Aurelia; People search works after a reservation
- s3.4.011: BOT DEE web answers beta (FloqR first, filtered Gemini web search in a pop-out, Master Admin Gemini tab); people and venue results as Mini cards or a multiPeople / multiVenue SMARTsearch pop-out; left speech bubbles; Room SMARTreservation asks to spell an unknown club, says when a venue has no VIP reserV yet, and shows the 3 closest venues
- s3.4.010: BOT DEE Face beta: the face stays visible as a small tile when a SMART card opens full screen, and Rooms show no big face (off by default, member-size tile when on)
- s3.4.009: BOT DEE founder bio (asked about the founder: 3 to 5 highlights, more on request; editable in Master Admin > BOT DEE > Personalization) and a male Gemini Live voice
- s3.4.008: Login blocks a second account: an email or mobile already on an older patron profile signs out and shows "You already have an account with b***.d**@hotmail.com"
- s3.4.007: Master Admin Release Control saves FloqCAST and BOT DEE again: the legacy supRstar and floqAi rows no longer hide the saved values
- s3.4.006: Master Admin: one Save all changes button for Release Control and one Save all tester changes button for Active beta testers
- s3.4.005: Master Admin beta testers show the FloqR profile name (masked email underneath); Off feature columns explain why they are greyed
- s3.4.004: BOT DEE Face beta: Anam talking avatar over BOT DEE Voice, behind botDeeFace (off until enabled; AI badge and disclosure always on)
- s3.4.003: BOT DEE Room SharedPayment pays through FLOQR Stripe Checkout (each member pays their own line; Stripe test mode in the sandbox)
- s3.4.002: SMARTview minis beta (People gender tone, Venue logo, Event time, Place full name; one full card or minis per reply, decided on the server; used cards recall) + Master Admin SMARTview Studio β with per-venue and per-event looks + Room: host decides (no voting), ask-to-be-host transfer, FloorPlan and SharedPayment pop-outs (beta, test payments) + one reason prompt per SMARTbackground
- s3.4.001: Room travel beta (Duffel, LiteAPI, Viator; mock-only behind roomTravel). Versioning: patch runs 001–100, then the minor rolls (s3.3.100 → s3.4.001)
- s3.3.102: SMARTvisual Studio raster upload limit UX (500 KB hint + friendly too-large message)
- s3.3.101: SMARTvisual Studio Place preview (city/kind card; no venue stub)
- s3.3.100: BOT DEE parser-first routing (language_help → Gemini; place_info + intro)
- s3.3.099: bugfix: BOT DEE Place vs People routing (deterministic s3.3.098 + intent parser s3.3.099 off)
- s3.3.097: BOT DEE 11-lang place/people lookup phrases (botdee-lookup-phrases-pack)
- s3.3.096: BOT DEE ambiguous city-or-person probes People first; mini People + Place SMARTlinks
- s3.3.093: BOT DEE Place SMARTview Phases A–C (router, smartViewPlaces, Studio place content)
- s3.3.092: BOT DEE Room SMARTreservation mini card + 60/40 session popout (no Place on same command)
- s3.3.091: BOT DEE Room and Place SMARTview session pop-out on botdee.html; Close returns to the same thread
- s3.3.090: Room SMARTview and Place SMARTview fill the screen in the same BOT DEE chat. Close returns to that thread
- s3.3.089: Place SMARTview tabs fill nights, age/dress, and address from onboarded clubs
- s3.3.088: Place SMARTview hides patron tags; Things to do / Security / Commute stubs
- s3.3.087: Place SMARTview card then natural ask; pasted Place copy is not a ShoutOut
- s3.3.085: BOT DEE city and place tokens in all 11 languages
- s3.3.083: Let's plan for Bali opens Bali Place SMARTview with the published SMARTbackground
- s3.3.082: Miami Place SMARTview uses the published SMARTbackground, not leftover Bali art
- s3.3.081: After Invite sent, type in this BOT DEE room; Search Join Now stays botdee.html?room=
- s3.3.080: BOT DEE VIP reserV map at Aurelia plus Miami Place SMARTview on mixed VIP input
- s3.3.079: Search Join Now attaches the existing BOT DEE Room SMARTview group chat (Don + Lorna names + shared turns)
- s3.3.078: Search SMARTnotification for a Miami-tagged room uses Place SMARTview cards
- s3.3.077: BOT DEE Room SMARTview Invite chip stays greyed with Invite sent (Lorna / MsLorna)
- s3.3.076: BOT DEE named Invite lorna + Search SMARTnotification for scheduled rooms + Miami-tagged Place SMARTview on Room SMARTview city asks
- s3.3.075: Room SMARTview shared picks + 60% host election, VIP session popouts
- s3.3.074: Headless ShoutOut collects from template collectableInput1..N
- s3.3.073: Aurelia Gallery drops four DonPapi/VIP shoutout tiles; Happy Birthday Maya stays first
- s3.3.072: Search SMARTnotification compact glass card matches the original Cancun phone layout; Damon stays demo-only
- s3.3.071: Room SMARTview Join Now or Set a schedule. A schedule is when the BOT DEE room starts and can appear on Search for invited Mingl friends. Join Now does not.
- s3.3.070: BOT DEE Room SMARTview: invite chips say That's you or Already in this session; no scheduled start
- s3.3.069: Demo Worker Mgmt: Find demo worker + Generate code and same-mobile Find patron / Preview / Merge
- s3.3.068: Patron merge card only on Duplicate Records; one Find patron per column; Master Admin copy (not Don)
- s3.3.067: SMARTvisual Studio Review / Publish: select a queued SMARTbackground, visible Publish, SOS2FA + reason
- s3.3.066: Place SMARTview stencil + background assignment and tags (Studio, compact cards, Features catalog filter)
- s3.3.065: SMARTvisual Studio Save uses Entity Management SOS2FA session (getSessionId), not an empty sessionId()
- s3.3.064: SMARTvisual Studio Create/Edit JPEG/PNG/WebP SMARTbackgrounds; Rights/source field removed
- s3.3.063: Features SMARTview Close + evidence catalog; compact Place SMARTview cards with admin-editable SMARTbackgrounds
- s3.3.062: Cache-bust stamps match the shipped search, Venue Command Center, and BOT DEE venue pages
- s3.3.059: Features SMARTview Production (Prod) status
- s3.3.057: Plain language on the BOT DEE version card
- s3.3.056: Features SMARTview eight-product catalog (BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema, Si-tube), BOT DEE retrieval, editorial approve (not published until Don approves)
- s3.3.055: Headless VIP reserV: book/hold a table phrasing, night rail, 2D map, cancel unmounts dock
- s3.3.054: BOT DEE people search is identity-only (not bios) and compact picker cards
- s3.3.053: Si-nema Search chrome is a vector mark with Site Chrome fills and transparent voids (White/Black PNG)
- s3.3.052: Required mobile is the FLOQR account unifier; Master Admin can merge duplicate patrons without deleting Auth
- s3.3.052: Mingl Search tile + profile avatar Mingl Chat follow Features & Services beta grant (legacy patron gate is live-only)
- s3.3.051: BOT DEE natural Cancun trip talk opens Room SMARTview (same card as Open Room SMARTview Cancun Trip)
- s3.3.050: BOT DEE Mingl session invites (friends only, host plus 7 guests, guests can invite) + FloqR Stripe shared tab
- s3.3.049: Beta Find patron by email; tester Save no longer waits on Audit Trail
- s3.3.048: Save busy ignores unrelated writes and reason-prompt logs
- s3.3.047: Gray Save after command received; Features SMARTview first slice on Master Admin BOT DEE SMARTviews
- s3.3.046: People SMARTview chip gaps + headless VIP reserV + Room SMARTview join; App Check plan-trace logs to Master Admin (enforcement off)
- s3.3.045: ShoutOut SMARTpreview shows the live LED template and updates as you edit
- s3.3.044: BOT DEE ShoutOut SMARTpreview collects template/@handle/media; core stays one-shot
- s3.3.043: Headless ShoutOut composer parity (classic-bw + Club Admin inbox + LED)
- s3.3.042: Mingl Search chrome from v3 white/teal/purple vector
- s3.3.041: BOT DEE + FloqR headless ShoutOut (club + message → Stripe or pending)
- s3.3.040: People lookup matches legal name, display name, handle, what-about
- s3.3.039: People card stacked layout (photo, name+handle, compact SMARTsummary)
- s3.3.038: BOT DEE throw a ShoutOut from chat (no stacked help dump)
- s3.3.037: BOT DEE SMARTview transcript scroll + rename saved chats
- s3.3.036: BOT DEE history collapse (+ / − Chats nest, Back to Search, recall kept)
- s3.3.035: Native select selected-value vertical centering (Appearance chrome + Master Admin BOT DEE Provider)
- s3.3.034: Version SMARTview card only on Ver / Vers / Version (live Operational probe + real Gemini model id; no six-phase dump)
- s3.3.033: BOT DEE Room SMARTview intent routing (confirmation card; group rooms not live)
- s3.3.032: BOT DEE Version SMARTview (Ver / Vers / Version aliases, honest stamps); SMARTcard / SMARTview hero uses public Profile Media slots
- s3.3.031: SMARTsummary source locale is patron UI language; fan-out includes English
- s3.3.031: SMARTview spelling + public-page Profile Media on People cards
- s3.3.030: Edit Profile iOS select text unclip + Account type help; My BOT DEE View my SMARTview (real patron card, mocks stay on Master Admin)
- s3.3.029: My BOT DEE iOS demeanor radios (custom 22px grid, cache-bust from s3.3.028)
- s3.3.028: People SMARTview v2 (inline patron card, owner edit, translation queue, Site Chrome)
- s3.3.027: BOT DEE recall after 300s pause — retrieve stored events, recap last two turns, discussed vs booked
- s3.3.026: BOT DEE first-use overlay + My BOT DEE prefs; sessions reset as new users; no Settings bar
- s3.3.025: BOT DEE personalization (name/demeanor/recap), short composer, Hello sir greeting, privacy Help
- s3.3.024: BOT DEE SMARTview link resolver + mock JSON fallback; Master hash #featuresBotDee-smartviews
- s3.3.023: BOT DEE personalization (name/demeanor/recap), short composer, Hello sir greeting, privacy Help
- s3.3.023: Master Admin BOT DEE subtabs always visible (showBotDeeMgmtPage cards-only)
- s3.3.022: BOT DEE chat-only; My BOT DEE on Feature & Orders; Master Admin BOT DEE subtabs (Pause / Legal / SMARTviews)
- s3.3.021: BOT DEE Settings bubble + hasUsedBotDee 0|1 first-use popout (saved chats no longer an inline card)
- s3.3.020: BOT DEE six-phase upgrade (opt-in memory, mock SMARTviews, legal gates) + AI Crawling Instant Crawl greys out on click; workspace tabs; last-run banner
- s3.3.019: AI crawl publishing rules, CSV import/export, past-event cleanup, crawl diagnostics
- s3.3.018: AI crawl Import datapoints, duplicate establishment check, club vs event
- s3.3.017: VCC queue links, FloqCAST label, AI crawl KPI jump, IP language, Prior/Future travel, nights/splash/handle
- s3.3.016: Site chrome applies on Back to Search and login without a manual refresh
- s3.3.015: My Profile hard refresh stays on My Profile; ShoutOut editor opens on Message
- s3.3.014: Profile country dropdown + PHILA retire + Master Admin 5-min rollup + BOT DEE chat-only
- s3.3.013: United States height defaults to ft; every other country defaults to m
- s3.2.29: PC Search composition centered (logo + Search + icons).
- s3.2.28: Template Description / How it works / Tag labels; Club Admin club-owned tags.
- s3.3.012: Height unit-first (ft/m guardrails) + structured RydR pickup (ZIP vs postal)
- s3.3.012: retire PHILA front+back pair template; keep nbaPhiladelphia76ers (76ERS)
- s3.3.011: ShoutOut page trail (button → venue → splash → checkout), Continue to Checkout one-tap lock, BOT DEE frameless photo pop-out
- s3.3.010: Master Admin sign-in load — defer Diagnostics / AI crawl / commerce / duplicates until panel open
- s3.3.009: BOT DEE public profile datapoints — opted-in music / food / travel / hobbies; photos as a gallery not storage URLs
- s3.3.008: BOT DEE mobile title+?, about-me/friends public profiles, version stamp
- s3.3.007: Stripe sandbox wiring — Connect → VIP Club Stripe, destination charges when ready (test keys only; no operator refunds).
- s3.3.006: BOT DEE durable threads — signed-in chat resumes after refresh or on a second device until the idle pause.
- s3.3.005: BOT DEE locale-filtered results + feature-access filtering + public profile tool
- s3.3.004: PHILA White/Blue colorway select on ShoutOut composer; blue Icon blanks from owner blue-pair control; white blanks from control C.
- s3.3.003: PHILA white Association RGBA blanks + FloqMedia-off pair; Terps throwback pair still unpublished; gated QA `maryland-terps-pair-qa.html` (unlock `terps-pair-qa`).
- s3.3.002: Maryland Terps throwback pair v2 — shared pair engine; catalog unpublished until front blank plate; PHILA v1 unchanged. Brief in reports/maryland-terps-jersey-v2/.
- s3.3.001: PHILA jersey pair v1 — back+front together 7s, optional ShoutOut 5s (blank = jersey only); FrameLoop asymmetric holds; package brief in reports/nba-phila-jersey-v1/.

- s3.2.101: ShoutOut Diagnostics (Master Admin), PHILA dual jersey, Baller's Alert upload chooser + face-camera oval; company max 18 UPPERCASE; Black Card + Black Card (Amex) removed from catalog (Alert kept); portrait decode + Gemini JSON harden.

- s3.2.96: Fix Terps/NBA missing jersey number (`digits` ReferenceError aborted paint + FloqMedia pin); jersey attribution no longer wipes mark; Use Past ShoutOut restores number; My ShoutOuts opens Completed when Saved is empty.
- s3.2.95: Terps/NBA FloqMedia under hem (height-fit kit), Baller rim restore, jersey remnant wipe, floqCast 100s, Gemini thinkingLevel LOW.
- s3.2.94: Baller corner scrub, NBA/Terps FloqMedia under kit, Halloween RIP grave top-left.
- s3.2.91: Baller card refine — clean silhouette (no white corner wedges), SVG EMV chip, name/company +10% and raised ~4mm off gold rim.
- s3.2.90: Critical log tab flash standard — Gemini API failures flash Master Admin Diagnostics → Application Logging until Acknowledge (same pattern as Security System Messages).
- s3.2.89: Baller face select shows immediate preview + runs Gemini mask on upload (not only on Submit).
- s3.2.88: Baller red halo behind card + transparent face slot; Gemini API access logs (30d, Master/FloqR Admin) + hourly failure inbox; BOT DEE bubble wrap.
- s3.2.87: Baller's Alert Upload+Take photo, Gemini 2.5 Flash portrait mask cutout, red card halo, company WE'RE OUTSIDE LLC max 25.
- s3.2.86: Fix ShoutOut/floqCast venue search — Aurelia (and other Firestore names) after fast catalog paint.
- s3.2.85: Master Admin Diagnostics → FloqCast connectivity logs tab; ICE/WebRTC appLogs category floqCast.
- s3.2.84: Baller face on roman + Rewards band; complete chip overlay; name raised; fast venue search.
- s3.2.83: Baller name/company type +50% same face; face oval −3mm/↓4mm +20%; bottom mark AMEX→Baller.
- s3.2.82: Baller's Express package art — face under helmet, name/@handle casing, optional blank company.
- s3.2.81: Baller's Alert face on Centurion medallion; identical Amex ornate rim; LED 96×48 / 64×48 / 64×32.
- s3.2.80: Black Card ($75) + Baller's Alert ($100) Baller's Express public; Amex twins Master Admin + Aurelia only.
- s3.2.77: Help/i18n verbiage BOT DEE only (no FloqAi in titles/bodies); from=botdee; search aliases keep floqai.
- s3.2.76: technical rename floqAi → botDee with dual-read.

- s3.2.79: Black Card ($75) + Baller's Alert ($100) Baller's Express public; Amex twins Master Admin + Aurelia only.
- s3.2.77: Help/i18n verbiage BOT DEE only (no FloqAi in titles/bodies); from=botdee; search aliases keep floqai.
- s3.2.76: technical rename floqAi → botDee with dual-read.

- s3.2.78: Black Card ($75) + Baller's Alert ($100) Baller's Express public; Amex twins Master Admin + Aurelia only.
- s3.2.77: Help/i18n verbiage BOT DEE only (no FloqAi in titles/bodies); from=botdee; search aliases keep floqai.
- s3.2.76: technical rename floqAi → botDee with dual-read.

- s3.2.77: Help/i18n verbiage BOT DEE only (no FloqAi in titles/bodies); from=botdee; search aliases keep floqai.
- s3.2.73: BOT DEE ? help documents Enter=Send / Shift+Enter=newline + chatable mood tip (all langs).
- s3.2.72: BOT DEE Enter=Send / Shift+Enter=newline; mood/"how are you" stays conversational (not search).

- s3.2.76: Technical rename floqAi→botDee (modules botdee-*, dual-read alias, getBotDeeAccess).
- s3.2.73: BOT DEE ? help documents Enter=Send / Shift+Enter=newline + chatable mood tip (all langs).
- s3.2.72: BOT DEE Enter=Send / Shift+Enter=newline; mood/"how are you" stays conversational (not search).

- s3.2.75: Remove botdee.html / botdee-search.html (404); BOT DEE speech; no BOT DEE patron copy.
- s3.2.73: BOT DEE ? help documents Enter=Send / Shift+Enter=newline + chatable mood tip (all langs).
- s3.2.72: BOT DEE Enter=Send / Shift+Enter=newline; mood/"how are you" stays conversational (not search).

- s3.2.74: Rename botdee.html → botdee.html; BOT DEE→BOT DEE help/labels (technical floqAi ids kept).
- s3.2.73: BOT DEE ? help documents Enter=Send / Shift+Enter=newline + chatable mood tip (all langs).
- s3.2.72: BOT DEE Enter=Send / Shift+Enter=newline; mood/"how are you" stays conversational (not search).

- s3.2.73: BOT DEE `?` help documents Enter=Send / Shift+Enter=newline + chatable mood tip (all langs).
- s3.2.72: BOT DEE Enter=Send / Shift+Enter=newline; mood/"how are you" stays conversational (not search).
- s3.2.71: Classic Halloween seasonal ShoutOut — $15, emoji classic board, graveyard art + ghost/Reaper/bat finale.
- s3.2.70: BOT DEE idle end (~60s) + offer-help only on start/resume.

- s3.2.71: Classic Halloween seasonal ShoutOut — $15, emoji classic board, graveyard art + ghost/Reaper/bat finale, rules block free create.
- s3.2.70: BOT DEE idle end (~60s) + offer-help only on start/resume; Master Admin Features Mgmt → BOT DEE idle setting.
- s3.2.69: BOT DEE cool/ok acknowledgments stay conversational.

- s3.2.70: BOT DEE Gemini AUTO fix (no allowedFunctionNames), identity/name replies, help popouts stay in viewport, robot-head chat avatar.
- s3.2.66: BOT DEE chat bubbles show avatar + speech-origin tip.

- s3.2.67: BOT DEE Gemini AUTO fix (no allowedFunctionNames), identity/name replies, help popouts stay in viewport, robot-head chat avatar.
- s3.2.66: BOT DEE chat bubbles show avatar + speech-origin tip.

- s3.2.66: BOT DEE chat bubbles show Site-chrome avatar + speech-origin tip.
- s3.2.65: BOT DEE welcome — “Hi, I am BOT DEE. How can I help you?”

- s3.2.65: BOT DEE welcome — “Hi, I am BOT DEE. How can I help you?”
- s3.2.64: BOT DEE greets on hello (client + server chitchat) — never a search-miss for greetings.

- s3.2.64: BOT DEE greets on hello (client + server chitchat) — never a search-miss for greetings.
- s3.2.63: Settings Search icon → rounded-square (no circular ring/crop); Search tile CSS border-radius 8.6% (SQ_CORNER/S).

- s3.2.63: Settings Search icon → rounded-square (no circular ring/crop); Search tile CSS border-radius 8.6% (SQ_CORNER/S).
- s3.2.62: Rounded-square Search feature icons (FloqCast/BOT DEE tips padded; VIP seats-removed lounge; ShoutOut tiffany OUT).

- s3.2.62: Rounded-square Search feature icons (FloqCast/BOT DEE tips padded; VIP seats-removed lounge; ShoutOut tiffany OUT).
- s3.2.61: Live Site chrome resync (no manual refresh) + profile card closes on nav / empty-box guard.

- s3.2.61: Live Site chrome resync (no manual refresh) + profile card closes on nav / empty-box guard.
- s3.2.60: Patron verbiage is BOT DEE (not BOT DEE); FloqCast CTA “Go live, start a cast”.

- s3.2.60: Patron verbiage is BOT DEE (not BOT DEE); FloqCast CTA “Go live, start a cast”.
- s3.2.59: FloqCast CTA “Go live, start a cast”; chat chitchat for greetings.
- s3.2.58: Black & Dark Green Search icons use Settings tings green #5ac783; Search icon order live on main.

- s3.1.110: Search placeholder = You may also search for: Clubs or Lounges (was example Hip Hop/EDM).

- s3.1.109: Xibo load-error Master Admin alerts + same-IP venue mismatch (dual-URL paste).

- s3.1.108: floqCAST idle 64×48 icon ~+30% + Select→Go live CTA; door pass portalHome fix.

- s3.1.107: VIP landing/Terms hero chrome pack + traditional Site chrome swap.

- s3.1.106: Search ShoutOut chrome pack; Display2 idle FloqCAST nightlife chrome; fix Site chrome Active label i18n (EN Θέμα / FR Motyw).

- s3.1.105: Site chrome on Release Control (isSiteChrome 0|1|2|4); Release Control / Test → live title polish.

- s3.1.104: Traditional site theme beta (full-site colors; Features traditionalTheme; removed Search chrome toggle).

- s3.1.103: Patron Nightlife/Traditional icon chrome go-live + FLOQR Twilio TURN for floqCast (getFloqCastIceServers).

- s3.1.102 (floqCast WebRTC hold): TURN + ICE restart + displayJoins debounce — stops ~10s live drops. Hard-refresh display2 + floqcast-preview (`?v=s3.1.102`).
- s3.1.101: Discovery crawl upsert + auto-approve (≥92%) + past-event lifecycle (mark/retire/remove).

- s3.1.100: Clear Washington, DC vs Washington State distinction in crawler markets/Places.
- s3.1.99: Washington daytime Places queries forced to DC (not WA state).
- s3.1.98: AI crawler adds daytime events (flea / fall festival / farmers & community markets) + Washington DC markets.

- s3.1.97: floqCast absolute preview URL (no blank Aurelia tab) + freeze/reconnect hold after stable ICE.

- s3.1.96: floqCast stick-with-answer ICE — stop Connecting-to-patron hang (ufrag hygiene + deferred callee ICE).

- s3.1.95: floqCast display2 stop Retrying-after-error storm — wait for phone rebuild on offer-error; backoff reattach.

- s3.1.94: floqCast canvas paints from visible preview video (iOS orientation); resizeMode none; Safari cannot fuse multi-lens.

- s3.1.93: floqCast canvas upright send — bake iOS orientation into WebRTC pixels so display2 matches phone preview (no forehead zoom crop).

- s3.1.92: floqCast drop landscape 1280x720 (iPhone top-strip crop on LED); Switch camera Front↔Back + facingMode toggle; H264 baseline/VP8 prefer.

- s3.1.91: floqCast LIVE black-board fix — keep session.status connected (not answered) so ICE continues; display rejoin + phone renegotiate; keep phone tab foreground.

- s3.1.90: floqCast prefers Front/FaceTime camera, contain framing on preview+LED, Switch camera; Safari has no Apple fused multi-lens stream.

- s3.1.89: Search listing Select follows product intent (floqCast / VIP / ShoutOut) via floqr-venue-actions registry — no more Floqcast query → ShoutOut templates.

- s3.1.88: floqCast Choose a venue uses browser geo for top 4 nearest clubs; type club/event name for matches.

- s3.1.87: floqCast Search mark SVG encoding fix (invalid 0x97 broke <img>); restore live duration arm after ICE; repair no longer counts ended sessions.

- s3.1.86: Master Admin Search shows test/Beta tiles (floqCast / VIP / BOT DEE); mark CSS no longer collapses icons.

- s3.1.85: Google/Facebook/Microsoft Welcome sign-in — no redirect on popup-closed (fixes stuck Redirecting… on GitHub Pages).

- s3.1.84: Club Admin Feature Mgmt tab — ShoutOut (Queue/Display/Template Mgmt), floqCast, VIP reserV as nested subtabs.

- s3.1.83: VIP isBooked booking control + Club Admin cancel with FloqMedia/Club Stripe refund-by-policy; Aurelia VIP tab + mark cache-bust.

- s3.1.82: VIP per-table Firestore status (tableNumber key, isBooked "1"/"yes" after booking).

- s3.1.82: Aurelia demo VIP default = FloqMedia Stripe; BOT DEE + i18n setup guide (Master/Club Admin).

- s3.1.82: VIP Club POS–first payment collectors (Toast/SpotOn preferred); Club/Master Admin connect + CSV + billing.

- s3.1.79: VIP reserV paid-before-booked + Club Admin VIP panel; mark inverted banquette + legible VIP reserV letter V.

- s3.1.78: floqCast locked to display2.html only (server + client); Display 1 no longer loads display-floqcast.

- s3.1.77: floqCast landing standardized to VIP header (FloqR → hero icon → title+?); floqcast-hero-icon; retire suprstr-logo on landings/display idle.

- s3.1.76: VIP reserV curved banquette Search mark (in-ring VIP reserV, enlarged ring); floqCast small-phone + LED woman silhouette + Display2 stream idle copy.

- s3.1.72: VIP map/list booked vs available sync — Aurelia floor SVG status-neutral; setStates includes available; overlay owns live status.

- s3.1.71: VIP ? nests intro/venue hints next to headings; table details as centered pop-out; vipInventory.isReserved 0|1; betaInvites.isBetaLinkused blocks invite reuse.

- s3.1.70: Beta invite clean UI (no green eyebrow/Signed-in; FloqR branding; booking disclaimer in ?; agreement v2 reverse-payments). VIP hero ? beside intro; no green Signed-in status.

- s3.1.69: Ship Priya Shah Search profile/inbox reconcile (TW→PS, soft-delete inbox counts) onto live Pages.

- s3.1.68: Restore Beta pill on Search shoutout-icon-card tiles (BOT DEE / floqCast / VIP) — CSS had only covered category-card.

- s3.1.67: Search BOT DEE/floqCast/VIP tiles — marks ~80% of black face, wordmarks stacked at bottom inside the button (ShoutOut visual weight).

- s3.1.66: VIP reserV no longer stuck on Restoring — catalog loads only VIP candidates (not ~590 club docs); Search tiles from s3.1.65 stay live.

- s3.1.65: Search tiles standardized — BOT DEE/floqCast/VIP wordmarks inside black faces; no Throw a ShoutOut / VIP reserV captions; floqCast cast-to-LED icon; 3-across mobile/tablet, one line on PC.

- s3.1.64: BOT DEE Search tile matches ShoutOut box — black face, same BOT DEE tiles mark, white BOT DEE label.

- s3.1.63: Beta-invite profile card uses signed-in session; Active beta testers compact table (≤3 lines).

- s3.1.62: Beta invite initializes Firebase before auth (no stuck Checking… when App missing); Sign in CTA fail-open.

- s3.1.61: Beta invite email/session handoff — persist invite `t`, Sign in CTA with returnTo (no stuck Restoring), absolute Inbox invite URL.

- s3.1.60: FloqR Inbox Read/Unread badge nowrap (no Rea/d wrap on mobile).

- s3.1.59: FloqR Inbox paints before template/BartR chrome (fixes stuck Loading vs menu 5/10).

- s3.1.58: Inbox-first FloqR Inbox load + floating New Message FAB; faster Recipient/@username lookup; Follow Service search haystack + loading UX.
- s3.1.57: Inbox Recipient type-to-search (no full directory dump); profile-menu .hidden fail-closed for every patron; beta-invite profile card + Agreement unlock.

- s3.1.56: Beta invite FloqR.app Agreement + Booking Disclaimer dual consent + join acknowledgement.

- s3.1.55: Features Mgmt rename; Release Control / Beta & Testing / Audit Trail sub-tabs with lazy load.

- s3.1.54: VIP Terms page (one checkbox + verbiage), venue-first search→map, mobile table info below map, post-pay confirmation receipt.

- s3.1.53: Master Admin hang fix: lazy network reports; Features beta/audit parallel load.

- s3.1.52: Features / Svc Status Mgmt rename; beta invite UX; agent audit attribution; classification+security always-apply.

- s3.1.51: VIP Aurelia Functions live; Stripe test-card tip on Pay deposit; Accept-all Terms; inventory summary.

- s3.1.50: VIP Aurelia hold/checkout live; Accept-all Terms; inventory summary status; featureGates.vipReservations on Aurelia.

- s3.1.49: VIP reserV chrome matches ShoutOut (scoped floor-viewer CSS); Aurelia 2D map + Explore 3D walk-through published.

- s3.1.48: VCC floqCast tab (not supRstar); profile menu VIP reserV link; vip.html FloqR+VIP hero + subscribed-venue search.

- s3.1.47: VIP reserV Phase 2 — inventory holds, Terms consent, FloqR Stripe deposit checkout, My Profile Reservations, vip-door.html check-in; VIP-B-24 receipt SMS + invoice redactor fixes.

- s3.1.46: VIP reserV Phase 2 — inventory holds, Terms consent, FloqR Stripe deposit checkout, My Profile Reservations, vip-door.html check-in; VIP-B-24 receipt SMS + invoice redactor fixes.

- s3.1.44: Rename product brand supRstar / SupRstR / suprstr to floqCast (feature key floqCast with legacy supRstar dual-read; pages floqcast-*.html; Firestore collection ids suprstrLive / suprstrSessions / suprstarRequests kept as storage ids).

- s3.1.43: Throw a ShoutOut from a club or event page goes straight to that club. The Throw a ShoutOut button on a Club Public Profile (and the new one on each upcoming event there) used to show a generic ad and then drop the patron back on Search. Now it shows the in-app ad for that club and then opens template selection for that club (the event name and date show under the club name). Signed-out patrons sign in first and land in the same place. The same link is used by the club website embed (new Throw a ShoutOut button and per-event link), BOT DEE assistant venue and event results, Master Admin Venue Links (new "ShoutOut link") and the Club Admin public profile report. If the venue is not available the patron lands on Search with a short message. Search itself is unchanged.

- s3.1.42: Heist FloqR card. On every Heist ShoutOut the card now plays "Caught in a HEIST", then "Presented by FloqMedia", then "Powered by FloqR Social OS", then "From @handle" when the patron shares a handle - 6 seconds each, then repeats. Without a handle it plays the first three. The card never disappears, and the Heist message stays on screen long enough for every line before the HEIST logo slide. Every other template is unchanged.

- s3.1.41: FloqR card on every board. The "PRESENTED BY FloqMedia" card no longer fades away for most of the cycle - it stays on screen on idle and live boards. When the patron ticks "Include my handle", the card plays like a GIF: PRESENTED BY FloqMedia for 6 seconds, then FROM @handle (Instagram or Mingl handle, or the entered display name) for 6 seconds, and repeats. Without a handle it stays on PRESENTED BY FloqMedia. Email addresses and phone numbers are never shown. Same behavior on Traditional Black and White, Heist, split media / birthday, Christine and every jersey (NFL and soccer).

- s3.1.40: Idle board text. "Use ShoutOut @ {club}" now always shows the whole club name on every board size (64×32 used to drop words, e.g. Heist lost "Washington DC"). The words wrap onto as many rows as needed, "@" stays with ShoutOut, and every row uses the same letter size - the largest that fits inside the board's safe margins. Display 2's idle screen (Be a SupRstar @ {club}) also fits on 64×32 boards now. Patron ShoutOuts, their 48-character limit and their sizing are unchanged.

- s3.1.39: Security fix for the LED boards. A crafted Display preview link (or a ShoutOut with a crafted background / photo link) could slip page code into the board and the Club Admin preview. Boards, template previews, the ShoutOut composer and Club Admin approve now only accept normal web image links (https or FLOQR's own images), plain colors and simple gradients, and escape everything else. Firestore rules refuse unsafe links and colors on ShoutOuts and on the live board record. Nothing changes for patrons or venues using normal ShoutOuts.

- s3.1.38: New Aurelia-exclusive ShoutOut template Shiloh ($30). Shiloh the cat sits on the left of the board and the patron's message glows in white on the dark side beside her; emoji are welcome. Offered only at Aurelia, flagged for every LED size (96×48, 64×48, 64×32) so it plays on whichever boards Aurelia has. Patron help and BOT DEE search ("Shiloh", "cat template") in all 11 languages.

- s3.1.37: Page links never carry a version number any more (owner decision Oct 10 2026). Search, My Profile, Club Admin, BOT DEE, Inbox / email / SMS notification links, Back buttons, sign-in return links and the My Profile Work Calendar frame all open plain URLs, so a saved or shared link always gets the current release. Old links that still have ?v= keep working (the value is ignored and not passed on). Only script / stylesheet / image tags keep ?v= for cache-busting, re-stamped by the bump script on every release.

- s3.1.36: BOT DEE links always open as ?v=<current package>&from=floqai — never an empty v, never "?&", and Display board links never get a v. My Profile / Club Admin / sign-in links stop falling back to old package numbers. Embedded pages (My Profile Work Calendar, Scheduling) show the "signed in on My Profile" hint as a small translated status line instead of a ? beside the big page title; help is never attached to a page's hero title.

- s3.1.35: BOT DEE and help links always carry the current package — no old "29.09" fallback when a page loads them before floqr-nav.js, and static hub links (BOT DEE, Scheduling, My Profile, Club Admin, Master Admin) follow each release. Staff Scheduling: "Assignee uid" becomes an "Assign to" picker that lists people by name and role (club team, promoting-company team, service members; Master Admins see the FLOQR directory) and fills their email / phone for notify. Every label and status on the page, plus the shift confirm list and assignment cards, is translated in all 11 languages.

- s3.1.34: Staff Scheduling (scheduling.html) finishes signing in again: the page app now starts Firebase itself, so a signed-in patron, Club Admin or Master Admin no longer sees "Restoring your FLOQR session…" forever. The free-text "Owner id" box is replaced by a Schedule for picker (My DJ schedule / Club / Promoting company) that lists only the clubs and companies you may manage (Master Admins get every club with search). Stored owner ids are unchanged. The Subscription card stays visible after sign-in, and choosing a club no longer writes to the club record.

- s3.1.33: Security patch. SMS and WhatsApp logs (Twilio SMS / WhatsApp / feature / compliance logs, club message deliveries and inbound replies, Twilio debugger events) never store the club daily code, sign-in codes, passcodes or recovery codes; they are masked before the row is written. Stored Twilio request paths no longer show the full Account SID.

- s3.1.32: In-app links (Venue Links, BOT DEE, Inbox, Back) now carry the current package instead of s3.1.26. System mail logs never store sign-in or SOS2FA codes: the body of a code email is not kept (only its template and a masked preview), and any code in other mail subjects or bodies is masked.

- s3.1.30: Features & Services links. Every place that links to Mingl, BartR, RydR, floqCast or BOT DEE (Search tiles, the profile menu, My Profile tabs and links, BOT DEE results) now follows the same Features & Services switches, and test features carry a Beta pill. Each feature stores two read-only datapoints, `enableFeatureLink` and `enableBetaFeatureLink`, kept in step with the switches by the server. Master Admin → Features & Services reads "Enable Feature" / "Enable Beta Feature" and "Revision N", the open link sits under the feature name, and the reason for a change is asked in a short prompt after Save (a bottom sheet on phones) instead of a box that was always on screen.

- s3.1.29: Master Admin layout. Features & Services → Feature & beta activity reads as a proper table on PC and as label / value cards on tablet and phone (long emails, IPs and hashes are shortened with the full value on hover; before / after changes open on demand). Tables inside Master Admin report boxes no longer squeeze columns to one letter per line. The stray ? beside the Network Intelligence Center title is gone; its help now sits on the All Locations card and explains what the network numbers mean and how to open one venue. Help popouts inside big headings use normal readable text.

- s3.1.28: Any Master Admin can unlock Entity Management with SOS2FA (Request SOS2FA Code, then Verify & unlock), not only the Super Admin. Master Admin means the server-issued `masterAdmin` / `superAdmin` sign-in claim, or a listed email that is verified. The code goes to the signed-in account's own email (and SMS when set). The break-glass recovery code is still offered only to listed accounts with a verified email.
- s3.1.27: Master Admin page accepts the server-issued `masterAdmin` / `superAdmin` sign-in claim, so a Master Admin whose Microsoft account reports an unverified email can open it. Without a claim, the listed email still has to be verified.
- s3.1.26: Security. Admin rights are decided only by the server (never by fields a patron can edit on their own profile), wrong SOS2FA / email codes now count toward the lockout, and assigning venue employees needs an SOS2FA session. Mingl chats, Mingl requests, blocks, inbox messages, Mingl photos and floqCast streams can only be read or changed by the people they belong to; the search index is written by Master Admins only. Master Admin by email now needs a verified email (rules + Functions), the unowned typo admin address is gone from every list, and Super Admin offboard protection reads the sign-in account (not the patron profile).

- s3.1.25: LED boards. The board size a club sets in Club Admin now wins over the packaged default; only approved ShoutOuts play on the board and anything else shows the club's idle board; an approved ShoutOut without an end time returns to the idle board after 10 minutes (even if the player reloads). Board text keeps its designed size and only shrinks when a line would not fit inside a small safe margin, words are never split or dropped, and the @handle pill shrinks instead of being cut off. ShoutOut and template previews render at the board's real pixel size so they look the same as the board.

- s3.1.24: Security rules Stages 2-3. ShoutOuts and guest list requests are visible to the patron who sent them and to that club's team; staff rosters, role requests, club settings, messaging credits and marketing campaigns are limited to the club's admins (customer service staff stay reachable); follows and RydR rides are private to their owner; club listings, events, media, live boards and DJ / promoter profiles can only be changed by their owner, the club's admins or Master Admins. Mingl Gist loads ShoutOut stories without the sender's contact details, and pages show a notice when something is hidden or could not load instead of an empty list.

- s3.1.23: Security rules Stage 1. Patron profiles are readable only by their owner and Master Admins; Search, Mingl, Services, My Profile, Club Admin and promoter reports load other members through the people directory, which leaves out contact details, consents, payment and security fields (Club Admins still see contacts for their own staff). Messages and Inbox are limited to the people in them, door codes and club message logs are server-written, and the floqCast board can only add connection data to a live session.

- s3.1.22: Data classification explains what to do at the top, saves every row with one **Save all classifications** button (SOS2FA + reason, one audit record), shows each row as Saved / Default / Edited / Needs review with a recommendation, filters to rows that need review, and lists what needs fixing in the live security rules. The retention column is now **Delete after (days)**.

- s3.1.21: Master Admin → Security → **Data classification** lists every Firestore collection with who may read it (Public, Patron, Regular employee, Privileged employee, Club Admin, Master Admin, own record), personal data, retention, a read-only System column, a role simulator, and an exposure report against the live security rules. BOT DEE now shows only answers that your account's classification allows, checked on the server. Staff marketing media consent is recorded when a patron joins a venue or event team.

- s3.1.20: Club Admin → Club Public Profile → **Website feed** generates a private link for the club's official website: an iframe, a JSON feed, and an events RSS feed with upcoming events, featured DJs, featured staff, and gallery photos (only sections shown on the public profile). Featured staff photos now need a consent confirmation before they publish. BOT DEE opens on its own page (`botdee.html`) instead of bouncing to event search.

- s3.1.19: Club Admin → Club Public Profile → **Featured service staff** is now a checkbox list instead of a "Name | Role | Bio | Photo URL" text box. It lists everyone already featured plus the club's staff from Employee / Worker Network. Tick who appears on the public club page, adjust the role shown under the name, and pick the photo: one of the person's own FLOQR pictures, or **Upload from computer** (saved to the club's media). No photo URLs. The public page logic is unchanged (it still shows the saved `featuredStaff` list). Labels and help are translated into all 11 languages.

- s3.1.18: ShoutOut composer → ShoutOut Recommendations shows a single **?** beside each heading (ShoutOut Recommendations, AI Recommendations, Trending ShoutOuts, Generic ShoutOuts). The old under-heading info popouts are gone, and the "Type a message…" / "Building personalized ShoutOut ideas…" status lines stay visible instead of turning into a second **?**. The four help topics are in BOT DEE search and translated into every supported language. AI Recommendations call Gemini through `aiSuggestShoutOut`; until Gemini API credits are topped up the server returns local fallback ideas.

- s3.1.17: Master Admin → Entity Management → Manage selected (club): Open Club Admin, Display 1, Display 2, Public profile and the new **Xibo Diag** button no longer navigate. Each shows a link panel with the full URL, **Copy**, and Open in new tab, laid out for PC, tablet and phone. Xibo Diag lists the Display 1 and Display 2 fallback URLs (`display-error.html?location=…&board=1|2&reason=xibo_page_load_error`) to paste into each board's Xibo error layout. "Allow application access" now explains itself (venue master switch: Club Admin locked, hidden from Search, venue features refused by the server; reversible, unlike Offboard). Phone and email links have no underline on any page and still dial / open mail. The club profile labels the FloqR handle button "Mingl". New gallery photos: "BusBoy - Papi's ClubTech Led 64x48 Mobile display" (BAD BOYS / BAD BOYS / NITE OUT) and the VIP Maya room with guests plus a busboy carrying the 64x48 "Go Maya" photo ShoutOut.
- s3.1.16: The Aurelia demo club (`temp-democlub-1`) is now "Aurelia (Demo Club)" in New York (1001 6th Ave, New York, NY 10018). The other nine temp demo clubs stay in Washington DC. Firestore club record, staff rows and the two workers' already-requested venue lists were updated to the new name; Google re-geocoded the club to New York for nearest-first search. Display URLs are unchanged: `display.html?location=temp-democlub-1`.
- s3.1.15: Pending Worker Requests shows one row per request. The "3 requests" merged row is gone: a worker cannot send a second request to the same venue (`hasMadeElectionRequest` + `electedRequestMadeTo`), so there is nothing to merge. The old Sept 1 repeat requests were closed as duplicates and the two workers who sent requests before the rule now carry both datapoints.
- s3.1.14: Club Admin → Employee / Worker Network: Approve on Pending Worker Requests works again. It used to stop when it tried to update the worker's own profile, which Firestore lets only the worker change; that update is now optional and the club staff row is saved, the request closed, and the worker notified in Inbox. A message under the card says what happened. Pending Worker Requests is now the first card in the panel. My Profile → Review & elect had the same Approve problem and is fixed too. A worker can no longer send a second association request to the same venue: each request sets `users.hasMadeElectionRequest = 1` and adds the venue names to `users.electedRequestMadeTo`. When the flag is 0 the list is not checked; when it is 1, the request form (My Profile → Services & Service Members, and `role-request.html`) refuses and names the clubs already requested.

- s3.1.13: Club Admin → Employee / Worker Network now lists only people linked to the club you have open (staff elected or approved there, the club's admins, and staff affiliated with it), and the role counts follow the same list. Before, it showed everyone with a staff role at any club. Elect Patron for Role now shows the matching patrons as you type; you tap Select on the right person and confirm "Elect {name} as {role} for {club}?" before anything is saved (before, it silently picked the first match). Rows that were only elected (never made CSR) no longer count as customer service representatives. The panel text is translated into all 11 languages and has a `?` help.
- s3.1.12: Tengo muchos dólares: the name and the typed line sit higher and are 15% bigger. Each loop now shows the words for 5 seconds, then the vault blows open and the $100 bills splash behind the text for 10 seconds (before, the splash waited 40 seconds and was hidden by the closing slide on the first run). The closing slide shows only the HEIST logo over WASHINGTON DC, centered both ways (the separate "HEIST DC" word is gone).
- s3.1.11: Every template card in the picker (default, Exclusive and search results) has a Preview button. It plays the template on the real board renderer with made-up text and type-matched sample art (birthday cake, ring and roses, club night, four illustrated football players), with a size switch for the venue's boards. Venue template tags: Club Admin → Role Activity & Permission adds two roles, Administer Templates (Template Administrator: read, add and remove tags) and Manage Templates (Template Manager: read and add tags). Assigned staff get an Inbox link to `template-tags.html`, and patron and Club Admin template search match those tags. Firestore rules enforce the roles (`venueTemplateRoles`, `venueTemplateTags`). Tengo muchos dólares and Football Intro now play on 96×48 boards only, and checkout forces 96×48 for them. The Tengo typed line is bigger and now reads "Tengo muchos dólares... I just did a heist!". "Zebbies All-Stars Football Intro" is renamed "Football Intro" everywhere (the board headline is now "{VENUE} FOOTBALL INTRO"; the old "zebbies all stars" phrasing still finds it).
- s3.1.10: Tengo muchos dólares (Heist DC) now takes just a name or @handle (max 14). The field suggests your own display name, Instagram and Mingl handles, plus public FLOQR profiles, as you type. The board shows the name, then types "Tengo muchos dólares.. just completed a heist!" one letter at a time over the vault, and the money flood uses novelty $100 bill art (not legal tender). Search: typing just the start of a template name ("Tendo Mucho") opens that template, and a search that doesn't say "events" or "clubs" now lists both matching events and matching clubs/venues.

- s3.1.9: Fix — a ShoutOut approved after a board's 10-minute reset stayed hidden behind "Use ShoutOut @ {club}". The board now always plays an approved ShoutOut, and Club Admin / SMS / WhatsApp approval clears the leftover idle marker.

- s3.1.8: Heist templates are easy to find for Club Admins and patrons. Club Admin → Customize a Template lists the club's own templates first, tagged "Exclusive at Heist", with one card per template (no duplicate Tengo card). Template search in Club Admin, the patron picker, Search and BOT DEE now forgives missing accents, a missing plural "s" and a small typo, so "Tendo mucho dolares" finds Tengo muchos dólares. Heist keeps every Heist template assigned (Vault Night, Police Car, Interrogation, Tengo muchos dólares, Zebbies All-Stars Football Intro).

- s3.1.7: Venue-only templates are easy to find. The template picker lists them under "Exclusive at {venue}" right below the Default Template, and typing a template name ("Football Intro", "Zebbies All-Stars", "Tengo muchos dólares") in Search or BOT DEE jumps to the venues that offer it. Zebbies All-Stars Football Intro is offered at Zebbies, Heist and Aurelia. Tengo muchos dólares starts like a normal ShoutOut; about 40 seconds in, the vault door blows open, big green $100 bills flood the whole board, then a smaller splash keeps going behind the text (the text always stays on top). Every club's idle board is "Use ShoutOut @ {club}"; a ShoutOut that ends (10-minute reset or Club Admin reset) returns the board to that message instead of leaving the last template up.

- s3.1.6: Search page content drops below the profile card and opens with the FLOQR logo (same unframed logo as the ShoutOut page). The "Throw a ShoutOut" button is now the ShoutOut icon with the title underneath; tapping either goes straight to choosing a venue — the old ShoutOut landing page ("Start ShoutOut" / "Back to Search") is skipped (markup kept until removal is approved). Ad splash FLOQR logo is unframed; FloqMedia contact links are no longer underlined.

- s3.1.5: The "Zebbies All-Stars" Football Intro template (`zebbiesFootballTeamIntro`, $30, four photos, 20 seconds) is now available at Heist Washington DC and Aurelia (`temp-democlub-1`) as well as Zebbies Garden. Composer, checkout (`commerce-functions.js`) and board all accept the three venues; the order keeps the venue it was bought for. The All-Stars headline and finale label use the venue brand (HEIST ALL-STARS, AURELIA ALL-STARS, ZEBBIES ALL-STARS).

- s3.1.4: Search in-app ad splash no longer shows a hardcoded venue (Zebbies Garden). Search paths (Clubs, Events, Lounges, Beach Clubs, Mingl, venue search) show the FloqMedia house card: "Ad Powered by FloqMedia", Contact Us, Facebook & Instagram @FloqMedia, www.floqmedia.com, sales@floqmedia.com, +1 (888) WE-FLOQQ (tap to call). Only club actions on a picked venue keep that venue's logo and name. The Zebbies demo campaign is `venueOnly` and rotates only at Zebbies. House labels translated in all 11 languages.

- s3.1.3: SOS2FA break-glass recovery code for the listed Super Admin accounts while SendGrid and Twilio are unpaid. Master Admin → SOS2FA gate → "No code arriving? Use recovery code". The code lives only in Secret Manager (`SOS2FA_RECOVERY_CODE`, owner-set, 12+ characters), works until 2026-10-16 04:00 UTC, 5 attempts per hour, verified Google email required, every use audited in `entityManagementAuditLogs`. New callable `verifySos2faRecoveryCode`.
- s3.1.2: Welcome sign-in buttons share one top-to-bottom blue → indigo → purple gradient, as if the stack were one block cut into buttons (`welcome-button-gradient.js` measures the visible stack). SMS and WhatsApp put their region on a second line, "(US & Canada Only)" and "(Worldwide)", with no wrapping. New chrome keys `app.smsOtpRegion` / `app.whatsappOtpRegion` in all 11 languages.
- s3.1.1: My Profile → App language. Picking a different language previews the Save button in that language with English in parentheses, for example "Salva (Save)", plus a short hint ("Tocca Salva per impostare FloqR su Italiano." with the English line in parentheses). After Save the page switches and the button returns to one word. New `FLOQRI18n.tIn(lang, key)` and chrome key `lang.switchHint` in all 11 languages.

- s3.1.0: Paid in-app ads, end to end. The Search loading splash rotates a real ad again (image or muted video, Sponsored badge, Learn more) and Mingl, Mingl Gist and RydR use the same rotation. Ads are created only through Functions (`createAdCampaign` → Stripe Checkout or invoice → `pending_approval` → Master Admin approve with SOS2FA); clients can no longer write `spotAdCampaigns`. Real impressions and clicks (`recordAdEvent`, de-duplicated, `adStats` / `adStatsDaily`) replace the made-up estimates. Shared ad composer (flyer or ≤30 s video, demographics) for Club Admins, Club Ad Posters (new REP permission / role), promoters, promotion groups and their elected members, DJs, photographers, service members, business accounts and FloqQ. SMS / WhatsApp intake: text a flyer or video to the advertising number, get a payment link (`ad-submit.html`), pay, receive an invoice (`ad-invoice.html`). Master Admin → Ad Management: Approval queue, Live & scheduled, Ad stats (clear one / all), SMS / WhatsApp intake (purge), Settings & billing (splash on/off and seconds, house/demo ads, intake, invoice accounts, audit log), Packaged demos.

- s3.0.112: Heist Washington DC — 96×48 display enabled and set as the default (Display 1, `display.html?location=heist-washington-dc`); Display 2 stays 64×32; 64×48 stays off. Firestore `clubLocations/heist-washington-dc` and the packaged venue both updated.

- s3.0.111: Welcome sign-in buttons show the icon and label left-aligned (panel Send / Verify buttons stay centered).

- s3.0.110: Features & Services access matrix — `IsFeatureEnabled=0` is off for everyone (Master Admins included); `IsFeatureEnabled=1` + `IsTestFeature=1` shows the Search button only to beta testers granted that feature (`betaTesters.features`), Master Admins open it from Features & Services; Master Admins cannot be beta testers. New callables `setBetaTesterFeatures` and `logFeatureAccessAttempt` (throttled, unchained denials). Signed-out visits to any satellite page redirect to the general FLOQR sign-in (`?profileRequired=sign-in&returnTo=`), not a Google-only card. Welcome buttons share the BOT DEE blue-to-purple gradient with white text and same-size email / SMS / WhatsApp icons; SMS OTP is US & Canada; WhatsApp is last.

- s3.0.109: Test-feature page guard starts Firebase itself when the page has no app script (RydR stayed blank) and denies cleanly on errors.

- s3.0.108: Master Admin → Features & Services — per-feature `IsFeatureEnabled` / `IsTestFeature` (Firestore `featureServices`), only ShoutOut live by default; test features visible to Master Admins + beta testers (Beta pill) and blocked on satellite pages for regular patrons; beta tester invites (Inbox link, account-bound, 7-day expiry) and revoke; test → live promotion log + GitHub `promote-test-to-main` workflow and `test` branch; hash-chained audit trail (ISO 27001 A.8.15 / NIST 800-53r5 AU) with integrity verify; `superAdmin` protected from self-write. In-app ad splash shows "…loading your search" for 5 seconds with no countdown or Skip.

- s3.0.107: WhatsApp OTP sign-in (Worldwide) via Twilio (`requestWhatsAppOtp`, `verifyWhatsAppOtp`) with forced compliance rows for every send / delivery status / verify; SMS OTP limited to US (+1); OTP divider removed; Privacy Policy · Do Not Sell links moved below the sign-in buttons in white; Welcome `?` explains OTP in 11 languages.
- s3.0.106: Location-aware search — nearest first then by name (GPS, then IP estimate, then profile city); "near me" in 11 languages; Google venue geocoding trigger + backfill (`onClubLocationGeocode`, `scheduledVenueGeocodeBackfill`); animated borderless BOT DEE dialog; Search for heading and venue tiles removed.
- s3.0.105: BOT DEE venue search on Search for (Events / Clubs / Beach Clubs / Lounges / Lounge-Clubs + genre + city word lists); Welcome `?` help; signed-in users skip the Continue interstitial.
- s3.0.104: Publish floqr-ad-pricing.js + patron-ad-campaigns.js to main so Functions CI (ad-campaigns-business tests) passes.
- s3.0.103: Privacy Policy + Do Not Sell/GPC + DSAR export/delete callables; ad personalization gate; privacyConsents owner rules.

- s3.0.102: Ad Campaign Mgmt card badge — Status / Shows on human labels + help (no raw preview · shoutout).
- s3.0.101: Ad Campaign Mgmt — Preview creative works; human form targeting (no raw JSON editors).
- s3.0.100: Master Admin Twilio/SendGrid tab labels (SMS Logs, etc.) + Ad Campaign Mgmt rename.
- s3.0.99: Master Admin header cleanup — remove FLOQR Master Admin / Network View eyebrows; nest portal scope + verified status in ? help.
- s3.0.98: Master Admin — remove Ops Status (BOT DEE help); Completed Log / Retention labels; SOC 2 copy in ? help.
- s3.0.97: Mass onboard for ready discovery cards + readiness report; lineup/residents page follow for DJ/promoter hints.
- s3.0.96: Instant Crawl Now on Master Admin — short job-cap run of the saved schedule with contact-lift stats vs prior baselines.
- s3.0.95: Discovery contact completeness — aggregator brand-domain preferencer, WhatsApp phone harvest, ordered crawl UI reads.

- s3.0.42: NFL dual LED fix  checkout uses nflJersey caps (not soccer 812); frame 2 solid black; NFL dual shout panel uses nflMainText slice (not soccer 14-char cap); FloqR card FROM @handle wiring + reusable paintFloqrCard.
- s3.0.40: NFL Eagles-silhouette photo kits + dual shoutout layout (96x48 side / 64x rotate); FloqR card Instagram opt-in separate from jersey name.
- s3.0.35: Classic B&W pre-shoutout idle uses dark board + white text (lower LED current); 64âÃ¹48 main text cap 48 chars; emoji on non-B&W templates; `classic-bw-pre-shoutout.mdc` rule.
- s3.0.34: ScammerVille NFL collar/helmet + per-screen photo sizing; jersey ShoutOuts save name-source as `attribution` for FROM on the FLOQR card.
- s3.0.33: NFL photo-back layout (name midway yoke/number, larger patron name, visible collar, helmet raised); regenerated 49ers + ScammerVille PNGs; `nfl-jersey-photo-backs.mdc` prompt rule.
- s3.0.32: Service members panel UX (profile guide in ? help, single submit, bottom confirmation); NFL photo-back jerseys (49ers + ScammerVille); Club Admin approval copy.
- s3.0.31: Services & Service Members help is patron-facing (no IsPatron flags); panel chrome + help localized in all 11 languages.
- s3.0.30: Service role request uses specialty dropdown + searchable multi-club picker; club admin indexed association queries.
- s3.0.28: full chrome+help locales for all 11 supported languages.
- s3.0.27: Full UI chrome packs for ru/nl/de/es (parity with en); patron/venueAdmin/serviceMember help locales (ru/nl); translation rule.
- s3.0.26: Privilege Admin Access help is SOS2FA-only; deep-link / partition design notes moved to `.cursor/rules/design-notes-*.mdc`.
- s3.0.25: Master Admin Entity Management defaults to Manage Entities (`#entityManagement`); deep links resume after sign-in then SOS2FA.
- s3.0.24: trim SOS2FA Privilege Admin Access help copy (Email and/or SMS; drop SMS-only path note).
**After every deploy / ready iteration:** follow [`STANDARD-AFTER-DEPLOYMENT.md`](./STANDARD-AFTER-DEPLOYMENT.md) (diagnostics, `?` help, dismiss behavior, live tests, profile pill, command confirmation popouts).

Live test URL: `https://jadzadco.github.io/shoutout-demo/?v=s3.0.16&start=search`

s3.0.16: General Notifications copy lives in the `?` help and BOT DEE, not as a paragraph on My Privacy. s3.0.15: ShâÃ¢â¬â¤ko Barcelona Cameroon jersey primary screen is 96âÃ¢ÎÃÃ¶48 (64âÃ¢ÎÃÃ¶48 secondary; 64âÃ¢ÎÃÃ¶32 still offered). s3.0.14: Cameroon jersey test at ShâÃ¢â¬â¤ko Barcelona plus 64âÃ¢ÎÃÃ¶32 and 64âÃ¢ÎÃÃ¶48 composer previews for ShâÃ¢â¬â¤ko, Zebbies, and LIMA Twist. s3.0.13: My Privacy General Notifications copy now covers patron user-record flags and paid Twilio SMS/WhatsApp for venues and independent service members. s3.0.12: Cameroon soccer jersey test also at Zebbies Garden DC and LIMA Twist (same Cameroon-only picker as Heist). s3.0.11: SOS2FA idle copy removed; Request Code `?` points at My Privacy Email/SMS. Profile Template Guide moved under Services & Service Members (gated by IsPatron / IsServiceMember). Member Type rename. s3.0.10: Cameroon jersey country name is baked into the PNG; patron name/number stay CSS. Heist DC soccer picker is Cameroon-only for live LED test. Composer/URL preview paints without Display Security. s3.0.9: Tanzania LED overlay (wordmark at collar, name/number up +7%, numbers center-justified) on every soccer photo kit. Composer cards show the real kit PNG tagged Soccer âÃ©â¬â Jersey âÃ©â¬â Country/Club, with 96âÃ¢ÎÃÃ¶48 / 64âÃ¢ÎÃÃ¶48 / 64âÃ¢ÎÃÃ¶32. s3.0.8: Soccer photo jerseys use one Cameroon/Morocco silhouette, team colors only, solid black LED backdrop. A named PNG always beats the CSS hanger (ignore jerseyCssBack=1). Proposed Tanzania, Ethiopia, Zambia, Ivory Coast, and South Africa kits are the live named files. s3.0.7: Master Admin Diagnostics âÃ³ÎÃÃ¡ÎÃÃ Mail Logging records every system-generated SendGrid email (success, failure, headers, body, TLS 1.3, delivery). s3.0.6: Search profile menu stays inside the dropdown (no leak over Clubs). Help `?` sits beside its label on phones. Remaining Search chrome follows App language (Back to welcome, Beach Clubs, Clubs, Lounges). s3.0.5: App language covers Language Settings report values, satellite page chrome, and the profile status menu. From Club Admin / Master Admin, patron links open in a new tab and show an in-app hold notice so the admin portal stays on this session. s3.0.4: SOS2FA request uses FloqR Email/SMS notification channels (not hardcoded SMS). s3.0.3: Every satellite page inherits the FLOQR session via `floqr-session-shell.js`.

## UI media input convention (required)

When adding or updating upload controls for logos, icons, profile photos, campaign art, or other patron/admin media:

- **Always provide a local file upload** (`<input type="file">`) as the primary control.
- Use `url-media-field.js` (`FLOQRUrlMediaField.bind`) to upload to Firebase Storage and store the resulting URL internally âÃ³ÎÃ©Â¼ÎÃÂ¥ do **not** expose a visible âÃ³ÎÃ©Â¼â¼Ã´paste URLâÃ³ÎÃ©Â¼â¬Â¥ field for logos/icons unless a legacy migration path is explicitly required.
- **Display URLs** for venue LED / Xibo boards (`display.html?location=âÃ³ÎÃ©Â¼â¬Âª` and `display2.html?location=âÃ³ÎÃ©Â¼â¬Âª`) must stay **stable** (no `?v=` cache-bust query). Configure once in Xibo; do not change the URL when app versions update. Cache-bust JS/CSS only inside the HTML (`script`/`link` `?v=`). Use `FLOQRNav.stableDisplayUrl` / `stableSecondaryDisplayUrl`.
- **After every webapp modification**, first verify GitHub Actions / Functions CI logs are green for the published commit, then email mobile preview links so testers can open live URLs on iPhone: Master Admin âÃ³ÎÃÃ¡ÎÃÃ **Diagnostics** âÃ³ÎÃÃ¡ÎÃÃ **Email mobile preview links**, or deploy/call Cloud Function `emailFloqrPreviewLinks`. See `STANDARD-AFTER-DEPLOYMENT.md` steps 7âÃ³ÎÃ©Â¼ÎÃÂ£8.
- **Product spelling:** always **ShoutOut** (capital O) in user-facing copy âÃ³ÎÃ©Â¼ÎÃÂ¥ not âÃ³ÎÃ©Â¼â¼Ã´ShoutoutâÃ³ÎÃ©Â¼â¬Â¥, âÃ³ÎÃ©Â¼â¼Ã´SHOUTOUTâÃ³ÎÃ©Â¼â¬Â¥, or âÃ³ÎÃ©Â¼â¼Ã´Shout OutâÃ³ÎÃ©Â¼â¬Â¥.
- Admin portal pages may still use `?v=` for cache-busting JS/CSS; venue board URLs should not.

## v29.09.8 highlights (publish when approved)

- **BartR** shared ecommerce frontend (barter + swag). Larger Search icon tile âÃ³ÎÃÃ¡ÎÃÃ `commerce.html`. US sellers manage products in My Profile âÃ³ÎÃÃ¡ÎÃÃ BartR Store. FloqR MoR; vendor ships.
- Contextual Back (`floqr-nav.js`): satellites âÃ³ÎÃÃ¡ÎÃÃ Profile and Settings; portals âÃ³ÎÃÃ¡ÎÃÃ Search (`?start=search`).
- Diagnostics package `v29.09.8` + live step-by-step tests in `STANDARD-AFTER-DEPLOYMENT.md`.
- Help / command popouts dismiss on outside click and Escape; profile status wired on BartR and other interactive pages.

Current live test URL after upload:

```text
https://jadzadco.github.io/shoutout-demo/?v=29.09.8&start=search
```

v29.09.8 focused manual tests:

1. Search BartR tile size + icon âÃ³ÎÃÃ¡ÎÃÃ BartR âÃ³ÎÃÃ¡ÎÃÃ Back to Search.
2. Portal âÃ³ÎÃÃ¡ÎÃÃ Mingl/Services/BartR (`from=portal`) âÃ³ÎÃÃ¡ÎÃÃ Back to Profile and Settings.
3. US BartR seller: enable store, Save (popout), publish product (popout), find on marketplace.
4. Fix Grammar personal corrections (`watz -> what's`) on Mingl Chat.
5. `?` help dismiss; profile pill on interactive pages; Master Admin Diagnostics for `v29.09.8`.

---

# Prior package notes (v29.08.2 and earlier)

Stripe implementation planning and test-mode deployment: see `STRIPE-INTEGRATION-PLAN.md` and `STRIPE-DEPLOYMENT.md`. v29.08 adds trusted Accounts v2 recipient onboarding, backend-only club/member bindings, transfer-capability checks before destination charges, removal of manual `acct_...` browser fields, seller-scoped products, private order access, transactional inventory holds, refund/dispute webhook tracking, protected webhook/account records, and focused Connect/rules tests. Do not enable live marketplace payments until the merchant-of-record, fee, authenticated refund/transfer-reversal, and tax gates in the plan are complete.

v29.07.1 is a backward-compatible template-management patch. Master Admin now provides `View`, display-aware `Preview`, `Edit`, and status-dependent `Activate`/`Deactivate` actions in Available Templates; the edit form can preview unsaved changes; and previews switch among the supported physical display types at their correct aspect ratios and pixel dimensions. Admins can set the main-message total, lines, characters per line, subtext/attribution limit, main text size, and subtext size. Text sizes are stored as a percentage of display height, included in patron submissions, and enforced by the live display renderer.

v29.07 adds normalized club/event addresses and short public locations; collapsible crawler JSON; public/search Genres; Pickup Robotaxi simulation with four booking modes; entity Commerce with Stripe Checkout and licensed photo/video sales; paid/free guest-list distribution; role-capacity service following and campaigns; videographer/camera-operator service membership; REP permissions and approval workflow; guest-list themes, main images, and Supporting Team; staffing association approvals; paid-service invoices, shipping/digital delivery, and analytics; and Master Admin template View/Edit/Activate/Deactivate controls.

Pickup is explicitly a simulation: it makes no charge, dispatches no vehicle, and uses fictional map, vehicle, safety-contact, charge/range, distance, fare, and ETA data. The proposed future provider contract is documented in `TESLA-ROBOTAXI-SIMULATION-API.md`.

v29.06 adds controlled ShoutOut background customization and a consolidated Club Public Profile media manager. Master Admin marks each template background as editable or locked. Club Admin can enable or disable patron customization per venue and can create club-only background variants. Patrons may use every original compatible template, see club-approved backgrounds, and customize only when both the template and club permit it. Club Admin now uses one photo/video input to add, edit, replace, reorder, promote, filter, trim, or delete public-profile media. Video playback windows are adjustable and capped at 15 seconds. Template layout, text positions, media placeholders, character limits, and screen-format tags remain protected.

v29.05 adds Firebase smoke-test progress and export diagnostics, Master Admin entity onboarding and registered-patron club-admin assignment, localized scheduled venue discovery, template and display-format management, a repaired packaged ShoutOut logo, no-crop media framing, custom-email five-minute OTP sign-in, Club Admin SMS MFA enrollment/challenge handling, and one-control multi-file Mingl profile media ordering.

The default Traditional Black and White ShoutOut now declares and enforces three lines, 15 characters per line, and 45 visible characters total. The same template metadata model can define limits for new templates.

Deployment and authentication setup: see `DEPLOYMENT-V29-08.md`. Rollback instructions: see `ROLLBACK-V29-08.md`.

This ZIP is a full web app package for upload to the GitHub repo root.

Current live test URL after upload (superseded by v29.09.8 header above when published):

```text
https://jadzadco.github.io/shoutout-demo/?v=29.08.2
```

Current release highlights:

- Adds v29.04 patron-facing club public pages at `club-profile.html?location={clubLocationId}`.
- Club pages use a minimal hero-and-sections layout for the club logo, main media, description, location, genres, hours, age policy, dress code, amenities, FLOQR services, contact information, social media, gallery, upcoming events, past events, featured DJs, featured waiters/waitresses/bottle service, and promotion groups.
- Featured DJs, service staff, and promotion groups open compact profile popouts instead of expanding the main page.
- Venue Command Center > Club Public Profile now controls public page content, featured people, promotion groups, publish status, and section-by-section visibility.
- FLOQR club search result cards now include `View Club` links alongside the existing ShoutOut/select action.
- Protected patron, Mingl Chat, guest-list, club admin, promoter admin, role request, and Master Admin pages now run a required-profile guard. Signed-in users without `users/{uid}.profileCompleted === true` return to profile creation before the original safe same-site link resumes.
- FLOQR Inbox now loads user-owned messages, notifications, ShoutOuts, guest-list requests, chats, and Mingl connections through scoped Firestore queries. The optional users/employee directory loads after the Inbox renders.
- Reusable FLOQR command acknowledgement now includes an automatically closing result popout plus a manual `Close Window` button.
- `Save Mingl Friend Settings` now uses the command acknowledgement popout.
- Received Mingl requests now include `Accept Mingl` and `Deny` actions on the main Mingl page, Patron Portal Mingl Requests, and actionable Inbox request messages.
- Firestore and Storage rule headers now carry the v29.04 package version. The new club public-profile fields use the existing `clubLocations` and `clubMedia` rules; no new rule behavior is required.
- Direct rollback note for this package is `ROLLBACK-V29-04.md`; the previous known-good full package is `ShoutOut-wepApp.v29.03.zip`.

v29.04 focused manual tests:

1. Venue Command Center: open Club Public Profile, enter club copy and featured people, change section visibility, save, and confirm the acknowledgement includes `Close Window`.
2. Public club page: open `club-profile.html?location=zebbies-garden-washington-dc&v=29.04` as a completed patron. Confirm hero, club actions, event sections, and visible owner-controlled sections render.
3. Talent popouts: tap a featured DJ, waiter/waitress/bottle-service member, and promotion group. Confirm each opens a compact popout and both close controls work.
4. Required profile: use a new account to open a direct club, Inbox, Mingl Chat, guest-list, or admin link. Confirm profile creation cannot be bypassed and the original link resumes only after the profile saves.
5. Inbox speed: open Patron Portal > FLOQR Inbox and confirm messages/counts render before the optional user directory finishes loading.
6. Mingl friend settings: save settings and confirm the visible success popout auto-closes and also provides `Close Window`.
7. Mingl requests: receive a request and confirm `Accept Mingl` and `Deny` appear in Mingl, Patron Portal Mingl Requests, and the Inbox request message.
8. Request synchronization: accept one test request and deny another. Confirm the request status updates for both patrons and chat opens only for the accepted request.
9. Master Admin: run Package Install Diagnostics and Rules Smoke Test for v29.04.

- Adds v29.03 ShoutOut editor layout, preview modal, Mingl Requests status, profile status, birthday/privacy, and Mingl friend settings updates.
- ShoutOut editor now keeps the Message card first, places `Preview ShoutOut` directly inside the Message section, opens preview in a modal, and auto-closes preview after 5 seconds.
- ShoutOut recommendations are now grouped into `AI Recommendations`, `Trending ShoutOuts`, and `Generic ShoutOuts`, with helper copy behind compact `?` popouts.
- Mingl Requests now separate `Sent Mingl/Friend Request` from `Received Mingl/Friend Request`.
- Mingl Requests now show a right-side `(sent/received)` status button. Clicking it opens a request-type summary popout; clicking elsewhere closes it.
- Patron Profile now includes birthday month/day only, with no birth year.
- My Privacy now includes birthday notification choices for allowing system birthday notifications and selecting who can trigger birthday notifications.
- Patron Portal now includes `Manage Mingl Friends` for close friends, exclude from viewing, exclude from contacting, and only disappearing messages.
- Language Settings now includes emoji skin tone preference for FLOQR-provided human-style emoji actions.
- Mingl Chat message edit now opens an inline mini editor instead of the browser prompt.
- Mingl Chat message actions now include forward, do-not-forward, and immediate disappearing message options.
- The top-right signed-in profile status pill is now injected on main user/admin/backend pages, excluding display output pages.
- Firestore and Storage rule headers now carry the v29.03 package version. No new rule behavior is required for these UI/data-field changes under the current authenticated-user rule model.
- Direct rollback note for this package is `ROLLBACK-V29-03.md`; older rollback/readme history is bundled in the included rollback history ZIP.

v29.03 focused manual tests:

1. ShoutOut editor: open a ShoutOut editor, confirm `Preview ShoutOut` appears inside the Message card, click it, confirm the modal preview renders, closes via Close, and auto-closes after about 5 seconds.
2. Recommendations: confirm AI, Trending, and Generic recommendation sections appear below Message and helper copy appears only via `?` popouts.
3. Mingl Requests: send or view Mingl requests, confirm the list is grouped into Sent and Received, and click the `(sent/received)` status to view the summary popout.
4. Patron Profile: save birthday month/day only, then reload Patron Portal and confirm values persist.
5. My Privacy: save birthday notification settings and confirm they persist.
6. Manage Mingl Friends: open the tab, search mutual Mingl friends, set close friend/exclusion/disappearing-message choices, save, and reload.
7. Mingl Chat: tap your sent message, choose Edit, confirm inline mini editor appears instead of a browser prompt. Test forward, do-not-forward, and disappearing actions.
8. Profile status: confirm the top-right profile status pill appears on the main app, Patron Portal, Mingl Chat, Master Admin, Venue Admin, Guest List, Promoter Admin, and Role Request pages, but not on the Xibo display page.

- Adds v29.02 ShoutOut recommendation, grammar dictionary discovery, and location-ranking test fixes.
- ShoutOut recommendations now use recommendation style, event/audience context, venue genres, profile signals, and past ShoutOuts as guidance without inserting visible `Tone:` or `Style:` wording into patron text.
- ShoutOut templates now expose safe display caps; the editor trims AI/manual text to the selected template's main and attribution/subtext character limits.
- The ShoutOut editor now includes an Event / audience context selector for Birthday, VIP/Table, R&B, Afrobeats, Latin/Reggaeton, Romantic, Graduation, and General Party.
- Patron Portal > Language Settings now shows exactly how to test personal dictionary corrections such as `watz -> what's` and `weakend -> weekend`.
- Club/event search now shows a visible ranking status line explaining whether nearby/profile location plus preferences are being used.
- Mingl Chat composer now keeps Correct Grammar/Spelling under Edit, removes low-value draft selection helpers, and keeps emoji shortcuts only as dynamic emoji actions.
- Mingl emoji actions now send lightweight animated reactions: heart pulse, confetti pop, fire lift, laugh pop, and smile pop before settling as normal emoji messages.

v29.02 focused manual tests:

1. ShoutOut recommendations: open a ShoutOut editor, select a template, choose a Recommendation style and Event / audience context, type a draft, wait one second, then click `Improve My ShoutOut`. Confirm suggestions change by style/context and do not insert literal `Tone:` or `Style:` labels into the message.
2. Template caps: switch between Traditional Black & White and any media template. Confirm the `Template display cap` line changes and long AI/manual text is trimmed before preview/submission.
3. Personal dictionary grammar: open Patron Portal > Language Settings, add `watz -> what's` and `weakend -> weekend` under My Personal Corrections, save, open Mingl Chat, type those words, then use Correct Grammar/Spelling. Gemini is tried first; if unavailable, only your saved corrections are applied.
4. Location-aware ranking: sign in as a patron with city/state/country and music preferences, search clubs or events near that city, then allow browser location once and deny it once. Confirm the ranking status line remains visible and matching nearby/preferred venues appear above unrelated cities.

- Adds Master Admin > Club / Promoter Onboarding for single-club creation, CSV club imports, and promoter onboarding records.
- New club onboarding writes `clubLocations`, `clubs`, and `clubOnboardingRecords`, then exposes the new club admin portal URL.
- Club Admin now supports venue media policy controls: 1 main media item, 5 public images, and 5 marketing videos with DJ/promoter datapoints.
- Club Admin now supports role election scaffolding for Club Admin, DJ, Promoter, and Waiter / Waitress / Bottle Girl, with patrons as the required worker source.
- Club Admin now supports up to 6 guest list campaigns, enable/disable controls, archive/reuse status, and event type choices for Free Admission, Free Admission with RSVP, or Ticketed.
- Mingl Chat filters diagnostic/demo chat rooms such as `Diagnostics Peer` and placeholder `Mingl Chat` from the patron-facing chat list.
- Mingl Chat renders participant chat rooms first, then checks older Mingl connections, reducing the blank `0/0` loading period.
- Mingl Chat shows clear loading/ready status while rooms are being checked.
- Mingl Chat action popout is constrained inside the selected chat window and scrolls when commands exceed the visible space.
- Package diagnostic checks can now be archived after they pass.
- Package diagnostic archives store when the test ran, when it was archived, package/check labels, status, and evidence.
- Package diagnostic archives can be downloaded as CSV from Master Admin > Diagnostics.
- The archive button now gives visible working/done/error status through the diagnostics status line.
- Firestore and Storage rule headers now carry the v29.02 package version.
- Direct rollback note for this package is `ROLLBACK-V29-02.md`; older rollback/readme history is bundled in the included rollback history ZIP.
- Adds v28.99 targeted ad campaign management and ShoutOut splash targeting.
- Adds separate demo ad campaigns for Cuisine Bantu, Puff Club, and Lima DC with their own media, copy, Canva source links, targeting tags, campaign datapoints, and analytics metadata.
- Adds Master Admin > Ad Campaign Management so admins can review and edit target tags, campaign datapoints, and optional required target groups.
- ShoutOut and club action splash ads now select eligible campaigns by patron datapoints instead of forcing one highest-scored ad forever.
- Campaign location targeting is optional and only enforced when a campaign explicitly defines required target groups.
- Adds `ad-campaign-preview-v28.99.html` for reviewing the current campaign creatives.
- Fixes the ShoutOut landing logo to use the official `images/shoutout-logo.png`.
- Adds manual diagnostics archive controls and crawl contact CSV/export controls.
- Historical note: v28.99 Firestore and Storage rule headers carried the v28.99 package version.
- Historical note: v28.99 direct rollback note was `ROLLBACK-V28-99.md`.
- Adds v28.98 Mingl Chat List Diagnostics Archive fixes.
- Restores the visible Mingl Chat room list by keeping the room list card separate from the selected-chat popout.
- Master Admin Feature Diagnostics now keeps Failed, Soft Fail, and TBI checks visible while archiving passed checks behind `View Archived Passed Diagnostics`.
- Mingl Requests now show readable separated lines for patron name, request status, explanation, shared datapoints, and action buttons.
- Help `?` popouts now close when the patron clicks anywhere else on the page, presses Escape, or opens another help popout.
- Removes the visible `Mingl Chat` card/frame from the main Mingl landing page. Chat access remains through the top `Chat` shortcut and the dedicated `mingl-chat.html` page.
- Mingl Chat now opens a selected patron conversation as a focused popout instead of dropping the chat window below the list on mobile.
- The selected chat popout includes a close button and no longer auto-opens the first room before the patron chooses a conversation.
- Main Mingl page no longer renders the extra embedded chat frame or the extra `Mingl Chat` card; it keeps discovery, matching, Mingl requests, and the top shortcut to the dedicated Mingl Chat page.
- Shared-background system messages now explicitly tell the receiving patron to tap `Approve Background` or `Keep Mine Private`.
- Shared Mingl chat background requests now create a real consent card for the other patron with `Approve Background` and `Keep Mine Private`.
- The composer `+` action menu retracts after a command runs or a media/background picker opens.
- Emoji shortcuts in the `Emoji Actions` section render as actual emoji symbols and send dynamic reaction effects.
- Tapping one of your sent Mingl messages opens message commands: `Unsend`, `AutoFix`, `Edit`, `Bounce`, `Explode`, `Scroll`, and `Disappear`.
- Adds standalone Mingl Chat text animations for `Bounce`, `Explode`, `Scroll`, and `Disappear`.
- Forces the standalone Mingl Chat script to rebuild old cached/partially uploaded composer markup into the requested clean layout: message box, Send, and a right-side `+` action popout.
- Firestore rules now allow participants to read older Mingl connection records that only stored `requestedBy` / `requestedTo`, so legacy accepted chats can be found and rebuilt.
- Restores older accepted Mingl conversations on the standalone Mingl Chat page by reading mutual `minglConnections`, normalizing missing/legacy `chatRooms`, and accepting older Mingl room markers such as `mingl_...` room IDs.
- Replaces the visible chat tool row with a compact action popout on the right side of the message input. Commands are nested under `Emoji Actions`, `Add Photo/Video`, `Edit`, and `Chat Background`.
- `Correct Grammar/Spelling` is executable from the nested `Edit` section, and sent-message actions still offer `Unsend`, `AutoFix`, `Edit`, `Bounce`, `Explode`, `Scroll`, and `Disappear` when tapping your own bubble.
- Mingl Chat media upload now supports both pictures and videos. Uploaded videos render in the message bubble with native controls.
- Mingl Requests remain on the main Mingl page, separate from the standalone Mingl Chat inbox.
- Repeated helper/instruction text across app pages now collapses behind compact `?` help popouts. The shared `helper-popouts.js` also watches dynamically rendered helper text.
- The highlighted Mingl Requests description is now hidden until the patron taps the `?` popout.
- Mingl Chat now has its own page: `mingl-chat.html`. The main Mingl page links directly to it, mutual Mingl request links open it, and old `patron-portal.html?tab=chats`, `?tab=mingl`, and `?tab=mingl-chat` URLs redirect to it.
- Patron Profile and Settings no longer presents Mingl Chat as an internal settings panel. It keeps a link to the standalone Mingl Chat page only.
- Fixes the v28.88 Package Install Diagnostics cache-bust mismatch where the current diagnostics still looked for `styles.css?v=28.87-mingl-chat-diagnostics`, `patron-app.js?v=28.87-mingl-chat-diagnostics`, and `patron-portal-app.js?v=28.87-mingl-chat-diagnostics`.
- Mingl uses one canonical chat inbox on the standalone page. The public Mingl page remains for discovery and matching, then routes chat into `mingl-chat.html`.
- Mingl chat media sending uses the composer action popout. If Storage rules are not deployed, the upload error clearly names the `mingl-chat/{uid}/{roomId}` Storage path.
- Manual `Fix Grammar` now runs when clicked without requiring the language settings toggle first. Gemini/Firebase Functions remains first, and patron personal corrections remain the local fallback.
- Height now stores a `heightUnit` datapoint. U.S. and Canada profiles default to `ft/in`; all other countries default to meters, with an editable unit dropdown.
- Club admins can reset the currently live display back to that club location's default ShoutOut.
- Official ShoutOut templates now have searchable `tags`, allowing contextual searches like birthday flowers, VIP table video, tattoo/ink, summer pool party, Ferrari, Lamborghini, fast cars, coupe, and luxury ride.
- Historical note: v28.98 Firestore and Storage rule headers carried the v28.98 package version.
- Historical note: v28.98 direct rollback note was `ROLLBACK-V28-98.md`.
- Adds v28.88 Mingl grammar and profile datapoint fixes.
- `Fix Grammar` calls Gemini through Firebase Functions first. If Gemini is unavailable, the browser only applies the patron's saved personal correction pairs and preserves the patron's My Word List. There is no generalized local typo dictionary.
- Adds editable `My Word List` and `My Personal Corrections` under Patron Portal > Language Settings. Patrons can save repeated typos such as `watz -> what's` or protect names, handles, slang, and preferred spellings.
- Gemini correction prompts now allow a patron to use the suggestion, keep the original, add the changed word to My Word List, or save the correction pair for repeated future typos.
- Adds `Height` as a user profile datapoint on first-time profile setup, Patron Portal profile editing, public profile preview, privacy datapoint selection, and Mingl contextual matching/search.
- Adds Master Admin > Club Admin URLs with direct `admin.html?location=...` and `display.html?location=...` links for each club/location.
- Fixes idle ShoutOut display fallback text so a non-Zebbies location with stale/default live content shows its own venue default, such as `USE SHOUT OUT @ SHâÃ¢ÎÃÂ¥KO` or `USE SHOUT OUT @ JOSEPHINE`.
- Mingl chat background changes now remain local to the requesting patron until the other patron approves the shared background request.
- Patron Portal Help now contains feature help sections for Mingl, ShoutOut, Bata, and Fix Grammar; Mingl Rules are no longer shown as the main Mingl Chat content.
- Historical readme/rollback artifacts are compressed into the included rollback-history ZIP so GitHub uploads stay manageable.
- Historical note: v28.88 also carried matching Firestore and Storage rule headers for that package.
- That package's direct rollback note is `ROLLBACK-V28-88.md`.
- Adds v28.87 Mingl Chat Diagnostics fixes.
- Public Mingl Chat and My Profile and Settings > Mingl Chat now keep the text input, picture control, Fix Grammar, and Send controls visible on mobile.
- Sent Mingl message actions still open by tapping/clicking the sent bubble, and `Unsend` is available only before the recipient reads the message.
- Incoming Mingl messages are marked as read for the viewing patron. Sent messages show a small thumbs-up `Read` marker after the recipient opens the chat.
- Updates Firestore rules to `v28.87-mingl-read-receipt-rules` so participants can write their own read-receipt metadata without broad chat access.
- Master Admin > Diagnostics now has a clear `Run Diagnostics` button for rerunning feature diagnostics and saving a fresh `featureDiagnostics` record to `aiDiagnosticsReports`.
- Mingl feature diagnostics now separate installed workflow health from live Firestore data coverage: zero live Mingl records is not treated as a feature failure when no Firestore error exists.
- `Mingl matching`, `Let's Mingl request workflow`, and `Mingl chat rooms` now explain whether no records were found yet, whether an optional participant query was blocked, and when to create/accept a Mingl request before rerunning diagnostics.
- The live Firebase rules proof remains `Run Rules Smoke Test`. If the latest current-package rules smoke test shows a failed result, publish the package `firestore.rules` and `storage.rules` in Firebase Console, then rerun that smoke test separately from `Run Diagnostics`.
- That package's direct rollback note is `ROLLBACK-V28-87.md`.
- Adds v28.86 Mingl Actions, Chat Media, and Personalized ShoutOut AI fixes.
- The public Mingl hero now replaces the old explanatory sentence with two icon buttons: `Chat` and `Search for People`.
- Personalized ShoutOut recommendations are now live/contextual. They rebuild from the current draft, selected tone, selected template, venue context, the signed-in user's own profile signals, and the user's own past ShoutOuts. Gemini receives this context through Firebase Functions when deployed; local personalized fallback remains available.
- Live Preview now also calls the display iframe renderer directly after load so selected image/video media appears inside the actual ShoutOut board instead of remaining as an `IMAGE / VIDEO` placeholder.
- ShoutOut confirmation now shows `Edit ShoutOut`, `Mingl`, and `Bata` actions. The old `Create another ShoutOut`, `Choose another location`, and `Sign out` actions are not used on the confirmation splash.
- Mingl sent-message actions now open from tapping/clicking a sent message bubble. Actions include `Bounce`, `Explode`, `Throw Graffiti`, `Edit`, `Auto Correct`, `Delete after read`, and `Unsend`; the old always-visible `Edit` button is removed. `Delete after read` soft-expires after the recipient opens the thread.
- Mingl chat pictures can be shared from public Mingl chat and My Profile and Settings > Mingl Chat. My Profile and Settings also supports a per-chat background image for the current patron.
- Updates Firestore rules to `v28.86-mingl-message-action-rules` for sender-only message action metadata.
- Updates Storage rules to `v28.86-mingl-chat-media-rules` for `mingl-chat/{uid}/{roomId}/...` and `mingl-chat-backgrounds/{uid}/{roomId}/...`.
- Updates Master Admin Diagnostics package checks, storage smoke tests, and manual feature tests for the v28.86 changes.
- The v28.86 rollback note is superseded by the current direct rollback note.
- Adds v28.85 ShoutOut Preview, Confirmation Splash, and Mingl Page fixes.
- ShoutOut media helper text now uses compact popout bubbles: Media details, Video trim warning, and How AI enhancement works.
- Live Preview now receives the selected local image/video preview URL before submission and renders it inside the actual ShoutOut display board. Submission still uploads and saves Firebase Storage URLs.
- Long video preview metadata is passed into the display iframe so the preview and final ShoutOut representation both respect the first-7-seconds rule.
- The earlier v28.85 two-action confirmation splash is superseded by the v28.86 `Edit ShoutOut`, `Mingl`, and `Bata` action set.
- My Profile and Settings > Mingl now uses a minimalist dashboard. `Mingl Rules` and `Mingl Requests` are nested buttons, request details show recent 10-day activity plus unresolved requests, and mutual Mingl Chat opens on a separate page with a Back to Mingl button.
- Updates Master Admin Diagnostics package checks and manual feature tests for the ShoutOut preview, popout helper text, confirmation splash, and separate Mingl Chat page.
- The v28.85 rollback note is superseded by the current direct rollback note.
- Adds v28.84 ShoutOut Media, Mingl Chat, and Grammar Settings fixes.
- Repairs media-capable ShoutOut templates so the editor shows one clear `Upload Image or Video` card with preview, `Remove file`, AI media enhancement controls, and a visible video trim warning.
- Long ShoutOut videos are not blocked. Patrons are warned and FLOQR uses the first 7 seconds through client trim where available, or first-7-second metadata/display fallback when browser trimming is unavailable.
- Adds nested `Ai Image/Video Enhancement` commands: `Neon`, `VIP Style`, `Club Ready`, `B&W`, `Warm`, and `Original`. Each command previews immediately, shows a temporary definition bubble, and `Apply filter` saves the selected enhancement metadata.
- Keeps Gemini image enhancement routed through Firebase Functions with no frontend API key. Browser filters remain the fallback preview path.
- Updates Mingl Chat on both the public Mingl page and My Profile and Settings to behave like a normal chat thread: message bubbles, current user on the right, recipient/system messages left/center, `Start the conversation.` empty state, immediate pending bubble after Send, and no confirmation/redirect overlay after sending.
- Adds `Language Settings` under My Profile and Settings with AI grammar/spelling assistance, correction mode, highlight options, preferred language, and tone preference.
- Adds `ai-grammar-service.js` plus the Firebase callable scaffold `aiSuggestGrammarCorrection`. Grammar correction processes draft text only when the user taps `Fix Grammar`; private drafts are not indexed or stored unless the user sends the message.
- Updates Master Admin Diagnostics package checks and manual feature tests for the ShoutOut upload card, nested AI media filters, Mingl chat bubbles, Language Settings, and grammar correction workflow.
- The v28.84 rollback note is superseded by the current direct rollback note.
- Adds v28.83 Mobile Mingl Datapoints and FLOQR Inbox fixes.
- Matched public Mingl cards now use nested datapoint categories, matching the public profile behavior. The old flat paragraph of datapoints was removed from matched cards.
- Mobile/tablet datapoint panels now open inside the card instead of floating off-screen on iPhone.
- FLOQR now marks browser mode as mobile, tablet, or desktop with `data-floqr-device` and matching root classes so responsive fixes can target the right device family.
- Adds device-specific responsive layout rules for mobile, tablet, and PC across patron pages, My Profile and Settings, Mingl, Master Admin Diagnostics, and admin report cards.
- `Messages` is renamed to `FLOQR Inbox` in the patron portal tab, overview metric, message list heading, profile menu, and relevant action feedback.
- Patrons can accept a received `Friend or Mingl Request` by clicking `Mingl Back` from FLOQR Inbox or from My Profile and Settings > Mingl > Mingl Requests.
- My Privacy checkbox labels now stay inside their cards on mobile Safari/iPhone layouts.
- Adds v28.83 package diagnostics and manual tests for mobile nested datapoints, responsive device categories, FLOQR Inbox rename, and Mingl Back acceptance.
- The v28.83 rollback note is superseded by the current direct rollback note.
- Adds v28.82 Mingl Requests, My Privacy, and Public Media Sharing.
- Adds the `Let's Mingl` request flow in the public Mingl room. Matched public patrons can request to Mingl, and full Mingl Chat opens only after both parties approve.
- Creates a `Friend or Mingl Request` notification/message/audit trail with timestamp, shared datapoint context, and requester location text when available.
- Adds realtime Mingl Chat rendering with sender-owned message editing, emoji shortcuts, and AI-ready spelling/grammar cleanup with local fallback.
- Keeps deterministic Mingl participant reads as the supported safe path. The optional participant array query remains non-blocking and should not be used as a reason to loosen Firestore rules broadly.
- Renames the patron portal to `My Profile and Settings` and removes the duplicate `Settings` / `FLOQR Settings` heading.
- Moves Privacy under `My Profile and Settings` and renames it `My Privacy`.
- Adds `publicMinglDatapoints` choices so patrons choose which datapoints can be public/shared and used for Mingl matching or other privacy-respecting features.
- Adds `Public Media and Data Sharing` under My Profile and Settings. Profile media uploads live there, captions are removed, and optional GPS metadata from JPEG uploads can be added to Travel only when the patron chooses it.
- Adds the shared `floqr-action-feedback.js` overlay for clear working/success/failure feedback on the new profile, privacy, media, messaging, Mingl, and diagnostics actions.
- Updates Firestore rules to `v28.82-mingl-request-chat-rules` for Mingl audit records, system request messages, and owner message-edit support.
- Adds Master Admin Diagnostics package checks and manual feature tests for the new Mingl, privacy, media, and action-confirmation behavior.
- The prior v28.82 rollback note is superseded by the current direct rollback note. Historical rollback/readme artifacts should not be included in future full packages.
- Adds v28.81 Manual Feature Test Diagnostics under Master Admin > Diagnostics.
- Adds a checklist of implemented or changed user-facing features with plain-English test steps and expected results.
- Master Admin can mark each manual test as `Succeed` or `Failed` and add a testing/failure note.
- Plain-language result choices are Succeed or Failed so the person testing the package can record what actually happened.
- Adds a live manual diagnostic TXT output that can be copied or downloaded.
- Adds a copy-ready Codex resolution prompt that automatically includes failed manual checks and Master Admin notes.
- Adds failed manual checks to the full `Export Diagnostics TXT` attention summary and COPY/PASTE FIX PROMPT.
- Adds package install diagnostics for the manual feature checklist UI, output builder, and prompt builder.
- Keeps package hygiene: the package root includes only the live `README.md` and the current direct rollback note.
- Adds v28.80 Location-Aware ShoutOut and Template AI.
- Adds `ai-location-service.js` with `getUserLocationContext(user)`, `rankLocationsForUser(locations, userContext)`, `geminiRankLocations(locations, userContext)`, and `localRankLocations(locations, userContext)`.
- Browser geolocation is requested only as an optional ranking signal. If the patron denies geolocation, FLOQR falls back to the signed-in user's own profile/settings city, state/region, country, preferred cities, favorite genres, venue types, and interests.
- Adds Gemini contextual ranking through the safe Firebase callable `aiRankLocations` when `FLOQR_AI_ENABLED` and Firebase Functions are configured. Local deterministic ranking remains the default fallback.
- Removes the fictitious Heist Houston test record from static/local club data and seed data. Seeder cleanup now marks obsolete Heist Houston Firestore and AI index records deleted so it does not appear in patron search, contextual search, default recommendations, or club cards.
- Enables Gemini-ready ShoutOut template help through `floqrSuggestShoutOutAsync` and the backend callable `aiSuggestShoutOut`. The UI keeps curated LED-safe suggestions as fallback and never exposes Gemini API keys in frontend code.
- Adds tone shortcut buttons for ShoutOut copy help: Birthday, VIP, Romantic, Party, and Classy.
- Keeps the default ShoutOut template gallery behavior: the first view shows only Traditional Black and White ShoutOut. Search, contextual recommendations, user-owned templates, and community matches reveal other templates.
- Keeps admin/official template layouts locked. Patrons can customize only backgrounds for saved variants.
- Improves media-capable templates with one clear `Upload Image or Video` control, `Remove file`, preview, AI media enhancement controls, and first-7-second video trim/warning behavior.
- Uploaded images and videos continue to use contained mobile previews with `object-fit: contain`, so portrait photos, landscape photos, and videos do not expand out of the editor.
- Live Preview stays below text inputs, AI suggestions, media upload, AI media enhancement, and submit controls.
- Adds package diagnostics for location ranking, Gemini ShoutOut help, obsolete Heist cleanup, media remove control, and the current direct rollback file.
- Keeps package hygiene from v28.79: future full packages should include only the live `README.md` and current direct rollback note.
- v28.80 test checklist: upload the package, hard-refresh with `?v=28.80-location-template-ai`, confirm Heist Houston is absent from club search, confirm nearby/preferred clubs rank higher, confirm Traditional Black and White ShoutOut is the only default template, search for `birthday template with flowers`, upload portrait/landscape/video media on mobile, remove the selected media, submit a media ShoutOut, approve it, and verify the display page renders the selected media.
- v28.80 rollback note: use only `ROLLBACK-V28-80.md` for the direct rollback path. The rollback restores the previous package files and does not remove Firebase Auth users, user profiles, ShoutOut history, Mingl data, Bata planning data, guest lists, or uploaded media.
- Adds the FLOQR AI-ready layer as a contextual platform service instead of isolated one-off AI features.
- Adds default-off feature flags in `shared-data.js`: `FLOQR_AI_ENABLED`, `FLOQR_AI_PROVIDER`, `FLOQR_AI_FALLBACK_MODE`, `FLOQR_AI_STUDIO_ENABLED`, and `FLOQR_AI_ASSISTANT_ENABLED`.
- Adds standalone AI modules: `ai-service.js`, `ai-index-service.js`, `ai-search-service.js`, `ai-notification-service.js`, `ai-assistant-ui.js`, `ai-template-studio.js`, `ai-media-service.js`, `ai-discovery-service.js`, and `ai-diagnostics-service.js`.
- Adds Firestore-ready schemas and rules for `aiIndex`, `aiUserNotificationPreferences`, `aiUserSignals`, `aiSearchLogs`, `aiRecommendations`, `aiDiscoveryQueue`, `aiAssistantSessions`, `aiAssistantMessages`, `patronTemplateVariants`, `aiTemplatePromptHistory`, `aiDiscoverySources`, `aiDiscoveryRatingCriteria`, `aiCrawlRuns`, `aiCrawlerSchedules`, and `aiDiagnosticsReports`.
- Keeps FLOQR AI disabled by default. With all AI flags false, the app loads normally and uses local contextual search.
- Adds `floqrSearch(query, context)` with local contextual fallback for venue, event, Mingl, and ShoutOut template search.
- Adds a flag-gated `Ask FLOQR` assistant shell after login when `FLOQR_AI_ASSISTANT_ENABLED` is true.
- Adds Settings > AI Notification Preferences in the patron portal.
- Renames the patron portal framing to My Profile and Settings and adds My Profile, My Privacy, AI Notification Preferences, My ShoutOut Templates, Public Media and Data Sharing, and related account surfaces.
- Adds patron-created ShoutOut template variants. Official/admin template layout stays locked; patrons can customize only the background.
- Adds template gallery sections: Official FLOQR Templates, My Saved Templates, and Community Templates.
- Adds FLOQR Studio / Design Background with AI UI. Live image generation is not configured yet, so it uses safe placeholder behavior and does not expose API keys.
- Adds ShoutOut media AI readiness: browser filter previews, enhancement metadata, AI-ready moderation fields, and first-7-second video trim behavior with user warnings.
- Adds Super Admin discovery-review tools on Master Admin > AI Crawling for public event/venue review, rating criteria, approve/reject/delete/duplicate actions, and soft delete/restore for `clubLocations` and `events`.
- Adds Master Admin Settings > Diagnostics with app-wide feature status, package checks, Firebase rules smoke tests, diagnostic export, and status labels: Pass, Soft Fail, Failed, and TBI.
- Adds a consolidated Master Admin > AI Crawling page for crawler criteria, crawl schedule, crawl review record creation, discovery review, consolidated crawl reports, collected-record analytics, and crawler JSON/profile imports.
- Adds crawler search criteria for rooftop lounges, rooftop bars, comedy shows, Latin and Arabic music, DJs, Ticketmaster/Eventbrite/resale ticket discovery, Dubai, Istanbul, Singapore, Thailand, Shanghai, and Western European market/language searches.
- Adds public profile language publishing choices so patrons can display their public profile in their preferred/original language or the English version. AI translation is scaffolded without frontend AI keys.
- Adds Package Install Diagnostics under Master Admin > Diagnostics so each package can verify its own feature markers after upload.
- Adds Firebase Rules Smoke Test under Master Admin > Diagnostics to verify signed-in Firestore and Storage rules compatibility after publishing a package.
- Fixes the v28.44 AI search package marker diagnostic so it checks the fallback engine in `ai-service.js` and the adapters in `ai-search-service.js`.
- Adds clearer Storage unauthorized guidance when deployed Storage rules are missing the package media paths.
- Separates discovered-record workflow statuses from feature-health statuses.
- Simplifies the crawler Market Language Plan explanation with a one-line format and examples.
- Adds a clearer onboarding/profile permission message when Firestore rules block `users/{uid}` profile save.
- Adds a Master Admin rules smoke test for the exact `users/{uid}` profile save path.
- Protects already-onboarded users from being treated as new users when Firestore profile reads are blocked.
- Preserves existing profile values by not writing blank onboarding fields over populated fields.
- Preserves existing `createdAt` values by only setting `createdAt` when the user profile document does not already exist.
- Adds a visible `FLOQR FIRESTORE RULES VERSION` note at the top of `firestore.rules` so Firebase Console rules can be checked quickly.
- Adds a Master Admin Diagnostics rules status panel showing the expected Firestore rules version, package rules note status, latest live smoke-test result, and overall rules status.
- Expands `Run Rules Smoke Test` into an app-wide rules compatibility diagnostic for core app collections, AI collections, Mingl/chat queries, and Storage paths required by FLOQR.
- Adds `Export Diagnostics TXT` under Master Admin > Diagnostics. The export includes current feature diagnostics, package install diagnostics, saved `aiDiagnosticsReports`, failure reasons/evidence, and a copy/paste prompt for Codex to fix the reported issues.
- Adds plain-English rules guidance in Master Admin Diagnostics so the page explains whether the package file is current, whether live Firebase deployed rules passed, the likely fix, and a copyable prompt for Codex.
- Carries forward the v28.57 Mingl/Storage rules work and supersedes it with the v28.59 rules notes below.
- Adds a safer Mingl fallback path so patron Mingl can read deterministic participant docs if Firebase rejects participant list queries.
- Cleans up Master Admin Diagnostics so old failed rules smoke tests are shown as historical reference, not current package failures.
- Uses scoped reads for protected collections in Diagnostics instead of broad collection reads that Firebase rules should deny.
- Fixes the older v28.53 package marker check so it no longer fails on wording that was intentionally simplified later.
- Updates Firestore rules to `v28.59-diagnostic-cleanup-rules` so temporary `diagnosticRunId` Mingl connection records can be deleted by their participant during the rules smoke test.
- Updates Storage rules to `v28.88-mingl-grammar-profile-datapoints-storage-rules` so uploads still require owner, size, and file-type checks while deletes use an explicit owner delete rule, including Mingl chat image/background paths.
- Adds step-level rules smoke-test evidence so failed Mingl/chat checks identify create/read/update/delete, and failed Storage checks identify upload/download/delete.
- Clarifies `Firestore: minglConnections participant query compatibility` as an optional compatibility check. If the deterministic Mingl participant lifecycle passes but the array-contains participant query is denied, Diagnostics now reports a non-blocking Soft Fail: `Optional participant query blocked; fallback participant document reads passed.`
- Keeps Firestore rules strict for Mingl. Do not loosen Firestore rules broadly or allow all signed-in users to list `minglConnections` just to make the optional query pass.
- Adds AI Crawler Profile Import. Crawler-discovered public club/event destination data can be formatted as JSON, saved as reviewable `aiDiscoveryQueue` import drafts, applied by Master Admin as missing fields only, or sent to a Club Admin as an import link.
- Consolidates crawler reports so matching clubs/events are grouped together. If crawler sources provide different non-empty addresses for the same destination, Master Admin sees an address-conflict warning before approval/import.
- The standalone AI Discovery tab was removed because it duplicated the newer `AI Crawling` page. The useful review/approval tools remain on AI Crawling: rating criteria, Review Discovery Queue, approve/reject/duplicate/delete, and listing delete/restore.
- Adds Plain-English crawl input on Master Admin > AI Crawling. Master Admin can type a contextual request such as `search for all clubs playing hip hop and EDM in Paris, Marseille, Monaco, St. Tropez, France`, build the search plan, and create one review record per city/genre/type search.
- Expands crawl requests into structured search jobs with city, country, language, genre, event type, query, and required datapoints. The example above creates eight search jobs: Hip Hop and EDM across Paris, Marseille, Monaco, and Saint-Tropez.
- Replaces confusing discovery queue output with review cards showing record type, name, description, address, phone, website/source, ticket link, city/country, categories, genres, missing required datapoints, and source-search links.
- Blocks approval of crawler-discovered clubs, lounges, rooftop bars, beach clubs, events, and comedy shows until required datapoints are filled.
- Adds Source Detail Extraction under Master Admin > AI Crawling. After opening a Google/Eventbrite/Ticketmaster/resale/venue result, Master Admin can paste the final source URL and copied page details, extract real datapoints, and save a proper review record.
- Adds Firebase callable `aiExtractPublicSourceUrl` for server-side public URL extraction. When deployed, it can fetch public Eventbrite/source pages, parse JSON-LD/metadata/text, and return structured review records that include date, time, address, ticket URL, source URL, categories, and missing-datapoint status.
- Explains the v28.64 miss: FLOQR generated a source-search URL but did not follow the Eventbrite page, so it could not extract visible details such as `30 Crosford Road Singapore 499550`.
- Adds deployable `functions/index.js` and `functions/package.json` for the FLOQR AI functions folder.
- Adds a search-results page guard. Google search pages, Ticketmaster search pages such as `ticketmaster.com/search?q=comedy+shows`, and Eventbrite directory pages are treated as candidate-finding pages, not final event records.
- Blocks saving broad search-results pages into `aiDiscoveryQueue` as approvable review records. Master Admin must open one specific event/venue detail page, provide a final event-detail URL, or paste copied event-card details before saving.
- Adds the same search-results guard to the Firebase callable extractor so frontend and backend behavior match.
- Adds raw crawled/input data and parsed data output to Source Detail Extraction previews and AI Crawling review cards. Master Admin can now see the original input/search/source snapshot beside the exact fields FLOQR parsed and saved.
- New records include `rawCrawlInput`, `parsedData`, and `extractionAudit` so cached/saved queue records can be distinguished from freshly extracted records.
- Adds stale crawl cleanup under Master Admin > Stale Record Cleanup. This soft-clears old generated/search-plan crawl records from active review without touching approved listings, user profiles, ShoutOuts, guest lists, or audit history.
- Fixes clean crawl query generation so recognized cities use their real country/region and do not inherit broad defaults. Example: `Singapore comedy show tickets` now plans a Singapore/Singapore record with a clean crawl query such as `comedy show Singapore tickets`, not a Western Europe/France queue record.
- Adds a dedicated Master Admin > Stale Record Cleanup tab. Stale records are queue records more than 4 days old, records referencing old Firestore/Storage rules, or records referencing old/unknown locations.
- Stale cleanup now covers both AI discovery queue records and club ShoutOut queue records. ShoutOut cleanup soft-marks queue records as `status: "stale"` with `staleCleanupStatus: "stale-shoutout-cleared"` instead of deleting approved/live ShoutOut history.
- Adds Master Admin > Duplicate Records to scan likely duplicate `clubLocations`, choose the correct primary record, and merge duplicate records into safe aliases.
- Duplicate merge keeps the primary club active and marks duplicates as `status: "merged"`, `active: false`, `canonicalLocationId`, and `mergedInto` instead of deleting records.
- Creates `clubLocationAliases/{duplicateId}` so old links, admin/display URLs, search records, events, ShoutOuts, and guest list references can resolve to the primary club.
- Adds a known static ShâÃ¢â¬â¤ko Barcelona alias so `ShâÃ¢â¬â¤ko Barcelona Beach Club` resolves to `ShâÃ¢â¬â¤ko Barcelona` and the duplicate no longer appears as a separate active static listing.
- Updates patron, club admin, and display routing to resolve club aliases before rendering public search, ShoutOut selection, admin queues, and LED/display live content.
- Updates Firestore rules to `v28.70-duplicate-alias-rules` for the new alias collection. Publish `firestore.rules` after installing this package, then rerun Master Admin > Diagnostics > Run Rules Smoke Test.
- Adds `Run Merge Diagnostic` on Master Admin > Duplicate Records so Master Admin can verify whether a merge actually completed.
- Duplicate Records now labels the data source. A successful duplicate scan uses live Firestore `clubLocations`; static fallback data is used only as alias evidence, not as the live duplicate list.
- The Duplicate Merge Diagnostic checks the primary club, duplicate club, `clubLocationAliases/{duplicateId}`, static fallback aliasing, and leftover references in `events`, `shoutouts`, and `guestListRequests`.
- Fixes the stuck `Merging duplicate club records...` state by catching Firebase write failures and showing the exact failure reason.
- Adds Master Admin click feedback so button/link clicks show a visible confirmation message while the feature-specific result loads.
- Makes duplicate merge alias-resilient. FLOQR now writes the core duplicate merge to `clubLocations` first, then attempts `clubLocationAliases` and `aiIndex` as optional follow-up writes.
- If deployed Firebase rules still block `clubLocationAliases`, the core duplicate merge can still pass: the duplicate club is marked `status: "merged"`, `active: false`, and points to `canonicalLocationId`.
- Alias-document permission problems now show as a targeted Soft Fail after the core duplicate merge, with the fix: publish `firestore.rules` containing `FLOQR FIRESTORE RULES VERSION: v28.70-duplicate-alias-rules` or newer.
- Defines merge completion by the canonical duplicate document. Once `clubLocations/{duplicateId}` has `status: "merged"`, `active: false`, and `canonicalLocationId` pointing to the primary, the merge is complete even if `clubLocationAliases` is unavailable.
- Adds a `Complete / Repair Merge Now` action directly inside the failed Duplicate Merge Diagnostic report.
- Updates the patron resolver so old duplicate links can resolve by reading the duplicate `clubLocations/{duplicateId}` document directly when `clubLocationAliases` is blocked.
- Adds deployable Gemini ShoutOut image editing through the Firebase callable `aiEnhanceShoutOutMedia`.
- Adds patron-side Gemini enhancement after original photo upload. If Gemini succeeds, the enhanced image becomes the selected ShoutOut media; if Gemini is unavailable, FLOQR keeps the original media and saves the fallback reason.
- Adds Master Admin Diagnostics callable probing for Gemini media editing. `ShoutOut: Media AI panel` now passes only when the callable is deployed and the `GEMINI_API_KEY` secret is available.
- Updates Firestore rules to `v28.74-gemini-media-editing-rules` with owner-visible `aiMediaEdits` audit records.
- Adds root `firebase.json` pointing Firebase CLI to the `functions/` folder with Node 22.
- Fixes Firebase Functions deployment guidance: install backend dependencies with `npm.cmd --prefix functions install` from the repo root before deploying `aiEnhanceShoutOutMedia`.
- Adds v28.76 Diagnostics Current Signal Cleanup. Historical cache-bust marker checks now pass as superseded when the current package intentionally replaces older package URLs, so the Attention Summary focuses on current failures instead of old package markers.
- Clarifies stale rules-smoke-test wording. If no current-package smoke test has been saved yet, Diagnostics now says this is not a deployed-rules failure yet and tells Master Admin to click `Run Rules Smoke Test`.
- Adds v28.77 Optional Participant Query Pass. When deterministic Mingl participant reads pass, optional `array-contains` participant query denials are treated as a privacy-compatible `Pass`, not a Soft Fail or Firebase rules issue.
- Keeps Firestore rules strict for Mingl/chat participant list queries. Do not loosen broad reads just to make optional compatibility queries pass.
- Adds v28.78 ShoutOut Template Gallery + Mobile Media Preview Layout. Initial ShoutOut template selection now shows only the official Traditional Black and White ShoutOut template until the patron searches or a contextual template hint is present.
- Fixes mobile uploaded image/video previews so portrait photos, landscape photos, and videos fit inside the preview area with `object-fit: contain` and viewport-based max heights.
- Keeps the editor flow in the intended order: template name, text inputs, AI ShoutOut recommendations, media upload, AI media enhancement controls, submit actions, then Live Preview.
- Adds v28.79 Package Hygiene Cleanup. Future full packages should include only the live `README.md` and the current direct rollback note, not historical `README-V...`, `ROLLBACK-V...`, or `rollback-v...ps1` artifacts from older packages.

## FLOQR AI Architecture

FLOQR AI is a contextual intelligence layer across ShoutOut, Mingl, Bata, venue/event discovery, admin review, notifications, and public profile/template discovery. The static frontend remains deployable to GitHub Pages and continues to use Firebase Auth, Firestore, and Firebase Storage.

Live in this package:

- Local `floqrSearch()` fallback with typo/synonym matching.
- Privacy-aware record filtering for public/shared/owned data.
- AI-ready data models and security rule blocks.
- Ask FLOQR assistant shell, disabled by flag.
- AI Notification Preferences persistence.
- Patron template variants with locked base template layouts.
- FLOQR Studio UI with safe background values.
- ShoutOut copy improvement fallback.
- ShoutOut media enhancement preview metadata and first-7-second video trim metadata.
- Firebase callable `aiEnhanceShoutOutMedia` for live Gemini image editing when Functions and the `GEMINI_API_KEY` secret are deployed.
- Super Admin discovery review and listing soft-delete UI on Master Admin > AI Crawling.
- Source Detail Extraction for followed Eventbrite, Ticketmaster, resale, venue, and comedy pages.
- Deployable Firebase callable `aiExtractPublicSourceUrl` for server-side public page extraction.
- Master Admin Diagnostics feature matrix, package checks, rules smoke test, and TXT export.
- Master Admin > AI Crawling page for crawler controls, crawl activity reports, consolidated collected-record analytics, manual crawl queue seeding, and AI Crawler Profile Import.
- Master Admin > Duplicate Records page for club duplicate diagnostics and safe merge-to-alias cleanup.
- Master Admin Package Install Diagnostics grouped by package version.
- Master Admin Firebase Rules Smoke Test with saved reports in `aiDiagnosticsReports`.
- Master Admin Diagnostics TXT export for sharing failure reports and fix prompts.
- Public profile language mode and English translation metadata in Settings.

Requires Firebase AI / Gemini configuration for live generative AI:

- Semantic AI search provider calls.
- Gemini media understanding and moderation notes. The package includes `aiEnhanceShoutOutMedia`, but it does not pass Diagnostics until deployed with the `GEMINI_API_KEY` Firebase Functions secret.
- AI background image generation/modification.
- Scheduled crawler execution through Firebase Cloud Functions or Cloud Run. The source URL extractor function is included in `functions/` and can be deployed with Firebase Functions.
- Backend video trimming with ffmpeg or approved AI/video processor for browsers that cannot create a client-side trim.
- Email/SMS notification delivery.
- Live AI translation of public profile text.

Frontend code must never contain AI API keys. Future live AI should use Firebase AI Logic when safe, or HTTPS callable Cloud Functions / Cloud Run Functions that verify Firebase Auth, role permissions, and visibility rules before calling Gemini.

## AI Privacy And Indexing Rules

AI may index, search, summarize, recommend, or notify only from public, shared, user-owned, or permissioned data. Allowed sources include published venue/event data, public profile fields, public DJ/promoter/club fields, public Bata listings, approved ShoutOut content, public/shared Mingl datapoints, and public patron template variants.

AI must not crawl or learn from private messages, private chats, private prompts, private template backgrounds, unpublished profile fields, non-public guest lists, private admin data, payment data, sensitive personal data, unapproved ShoutOut submissions, or any document where `visibility !== "public"` unless the current user owns it or has permission.

Protected terms must not be translated or altered: FLOQR, ShoutOut, Mingl, Bata.

## Template Variant Workflow

Patrons choose an official/admin ShoutOut template, click Customize Background, choose a safe color/gradient or upload an image, optionally enter an AI prompt, and save the variant as private or public. Saved variants appear in Settings > My ShoutOut Templates. Public variants can appear in Community Templates, template search, and the patron public profile when `isPublicProfileItem` is true.

Patrons cannot change layout, text positioning, media placeholder position, video placeholder position, font rules, animation timing, template structure, approval format, or display format.

## Template Pricing Policy

The Traditional Black and White template (`blackwhite`, class `classic-bw`) is always free for patrons. Do not assign a paid price to this template in frontend metadata, checkout payloads, or backend pricing logic.

Storage paths:

```text
template-backgrounds/{uid}/{variantId}/uploaded/
template-backgrounds/{uid}/{variantId}/generated/
```

## Media AI Workflow

The ShoutOut editor has an AI Media Enhancement panel with browser filter previews: Bright, Contrast, Neon, VIP Gold, Club Ready, Black & White, and Warm. For photos, selecting `Use Enhanced` uploads the original image first, then calls the Firebase callable `aiEnhanceShoutOutMedia` when deployed. The callable verifies Firebase Auth, confirms the Storage path belongs to the signed-in user, sends the image to Gemini from the backend, stores the edited image under `enhanced/`, and returns `enhancedMediaUrl` plus provider/model metadata.

If Gemini is not configured, FLOQR does not break the ShoutOut flow. It keeps the original media, saves the fallback reason in `aiMediaSafetyNotes`, and Diagnostics keeps `ShoutOut: Media AI panel` in Soft Fail until the backend callable and secret are live.

Videos longer than 7 seconds are not blocked. The user is warned, FLOQR selects only the first 7 seconds, and the app attempts to create a trimmed browser-side WebM upload under the `trimmed/` path. If the browser cannot create the cut, the app still saves trim metadata and the display renderer loops only the first 7 seconds. Backend AI/video trimming should later replace this fallback for permanent server-side cuts.

```text
Warning: this video is longer than 7 seconds. FLOQR will cut and use only the first 7 seconds.
```

Storage paths:

```text
shoutouts/{uid}/{referenceOrId}/original/{fileName}
shoutouts/{uid}/{referenceOrId}/enhanced/{fileName}
shoutouts/{uid}/{referenceOrId}/trimmed/{fileName}
```

Firestore ShoutOut records now support selected/original/enhanced/trimmed media fields, trim metadata, trim processing mode, enhancement metadata, safety status, and safety notes.

Gemini setup:

```bash
firebase functions:secrets:get GEMINI_API_KEY --project shoutoutdemo-5b402
npm.cmd --prefix functions install
firebase deploy --only functions:aiEnhanceShoutOutMedia --project shoutoutdemo-5b402
```

If `GEMINI_API_KEY` does not exist yet, run `firebase functions:secrets:set GEMINI_API_KEY --project shoutoutdemo-5b402` before deployment.

Also publish `firestore.rules` so `aiMediaEdits` owner-visible audit records are allowed. Frontend code must never contain the Gemini key.

## AI Discovery Workflow

Backend scheduled discovery should run 4-6 times per day, prefer official APIs/feeds, respect robots.txt and site terms, and never scrape private or login-protected content. Target sources include Ticketmaster, Eventbrite, approved resale partners, official venue websites/feeds, comedy shows, nightclubs, lounges, rooftop lounges, rooftop bars, beach clubs, brunch parties, pool parties, summer parties, DJ events, promoter events, Latin music, Arabic music, and DJs.

AI Discovery is the queue/review workflow. It is not a separate Master Admin tab in this package; review and approval live under Master Admin > AI Crawling.

Flow:

```text
Public source -> crawler -> AI classification/scoring -> aiDiscoveryQueue -> Super Admin review -> approved live collection
```

Discovered records must not publish directly. Super Admin can edit, approve, reject, delete, or mark duplicates. Approved venue records write to `clubLocations`; approved event/comedy/ticket records write to `events`; both get indexed for AI/contextual search.

Club public profiles are public search records. When a club admin claims ownership by subscribing to FLOQR, they can modify the club public profile fields: address, official website, email, social media handles, and telephone number. Third-party taxi hailing is modeled as a future partner integration, not a crawler input.

## Master Admin Diagnostics

Open Master Admin > Diagnostics to review:

- App-wide feature health from authentication through ShoutOut, guest lists, Mingl, chat, Bata scaffolding, AI search, AI Crawling/discovery review, templates, club profiles, ticketing, and partner integrations.
- Status labels: `Pass`, `Soft Fail`, `Failed`, and `TBI`. `Soft Fail` means the feature is implemented and safe, but has missing optional data, a fallback mode, or a non-blocking setup gap. It is not the same as a broken feature.
- Package install diagnostics and Firebase rules smoke tests.
- Diagnostic TXT export with failure reasons and a copy/paste fix prompt.

## Master Admin AI Crawling

Open Master Admin > AI Crawling to manage crawler setup and crawler-derived data:

- Plain-English crawl input. Type one contextual request and click `Build Search Plan` to see the expanded searches before creating records.
- Search-plan expansion. FLOQR parses cities, countries, genres, languages, event types, and ticket/source intent, then expands them into city x genre x event-type jobs.
- Example: `search for all clubs playing hip hop and EDM in Paris, Marseille, Monaco, St. Tropez, France` expands into eight search jobs: two genres across four cities.
- Crawler search criteria including search text, genres, languages, cities, regions, countries, event types, and market/language plans.
- Schedule settings for every 4 hours, six times daily, daily, or manual-only mode.
- Manual crawl button that writes `aiCrawlRuns` and review-only `aiDiscoveryQueue` records with required datapoint checklists and source-search links.
- Source Detail Extraction. Paste the final Eventbrite/Ticketmaster/resale/venue source URL and copied page details, click `Extract Source Details`, then save the extracted review record into `aiDiscoveryQueue`.
- Search-results page guard. If the source URL is a broad results page, such as `ticketmaster.com/search?q=comedy+shows`, FLOQR explains that the page is not a final event/venue source and blocks saving it as an approvable review record.
- Firebase source extraction. If `aiExtractPublicSourceUrl` is deployed, FLOQR fetches the public page server-side and extracts JSON-LD/metadata/text. If the callable is unavailable, the page still parses pasted source details locally.
- Raw and parsed output. Source Detail Extraction and discovery review cards show `rawCrawlInput` and `parsedData` side by side. `rawCrawlInput` contains the plain-English crawl request, generated search job, pasted source text preview, source URL, or search-results URL. `parsedData` contains the event/club fields FLOQR will use for review, approval, search, and import.
- Stale record cleanup. Open Master Admin > Stale Record Cleanup to search AI discovery queue records and ShoutOut queue records. A stale record is a queue record more than 4 days old, a record that references old Firestore/Storage rules, or a record that points to an old/unknown location.
- Stale ShoutOut cleanup. Pending club ShoutOut queue records older than the threshold, tied to old/unknown locations, or referencing old rules can be soft-cleared. FLOQR sets `status: "stale"` and `staleCleanupStatus: "stale-shoutout-cleared"` so club admin queues stop showing the stale item while the record remains available for audit/review.
- Stale crawl cleanup. AI discovery queue cleanup marks stale queue records with `crawlResultStatus: "stale-cache-cleared"` and leaves approved listings, profiles, ShoutOuts, guest lists, live display content, and audit history untouched.
- Clean crawl query output. Fresh search-plan records use city-aware clean crawl queries. Recognized cities such as Singapore, Dubai, Istanbul, Paris, and Shanghai carry their own country/region, and generated source links avoid repeating broad criteria text across Ticketmaster, Eventbrite, Google, and resale searches.
- Crawl activity reports, consolidated collected discovery records, and analytics insights such as status mix, cities, countries, genres/tags, sources, star ratings, high-value candidates, and market gaps.
- Duplicate destination consolidation. Matching clubs/events are grouped by normalized name, city, country, and destination type.
- The consolidated report consolidates duplicate clubs/events so the same destination does not appear as separate records with conflicting addresses.
- Address-conflict warnings. If multiple crawler sources claim different non-empty addresses for the same club/event destination, Master Admin sees an address-conflict warning before approval/import.
- AI Crawler Profile Import. Public-source club/event destination data can be generated as JSON, saved as `aiDiscoveryQueue` import drafts, applied by Master Admin as missing fields only, or opened by Club Admin through a `profileImportDraft` link.
- Required datapoints. Clubs, lounges, rooftop bars, and beach clubs need name, description, address, city, country, phone, website/source, categories, and genres before approval. Events and comedy shows need name, description, location, address, city, country, phone, source/ticket link, categories, and comedy date/time when applicable.

The import workflow does not overwrite existing club profile values. Master Admin import applies missing fields only. Club Admin import links prefill the public profile editor and require the Club Admin to review and click Save Public Profile.

Automatic internet crawling runs in backend code using Firebase scheduled functions or Cloud Run. The package includes Firebase callable source extraction for public URL detail parsing. The scheduled crawler should validate official APIs and public source terms, handle robots.txt, deduplicate records, classify event/venue type, rate records from Super Admin criteria, and write only to `aiDiscoveryQueue`.

## Master Admin Duplicate Records

Open Master Admin > Duplicate Records when two public club profiles represent the same institution, such as `ShâÃ¢â¬â¤ko Barcelona Beach Club` and `ShâÃ¢â¬â¤ko Barcelona`.

- Click `Refresh Duplicate Scan` to find likely duplicate `clubLocations` by normalized club name, city, country, brand, website, and address.
- The scan summary shows whether the list came from live Firestore or failed back to static alias evidence. If it says `Live Firestore: clubLocations`, the records are not hardcoded.
- Select the record that should remain as the primary club.
- Click `Complete / Repair Merge Into Selected Primary`.
- Click `Run Merge Diagnostic` when you are unsure whether the merge completed. The report returns Pass, Soft Fail, or Failed with the specific reason.
- If the diagnostic fails, click `Complete / Repair Merge Now` inside the report. That action writes the canonical duplicate document fields directly.
- If `Alias document ... permission-denied` appears, publish the package `firestore.rules` in Firebase Console when convenient. With v28.73, you can still complete the merge before publishing rules because the canonical duplicate document no longer depends on the alias document write.
- With v28.73, the canonical duplicate document is the source of truth. `clubLocationAliases` is helpful, but not required for merge completion.
- FLOQR keeps the primary record active, adds `aliasLocationIds`, `aliasNames`, and search keywords to the primary, and marks the duplicate records as `status: "merged"` and `active: false`.
- FLOQR writes `clubLocationAliases/{duplicateId}` with the canonical primary club id. Old patron, club admin, display, and record links can then resolve to the primary club instead of showing a duplicate.
- The merge updates common related references in `events`, `shoutouts`, and `guestListRequests` where the duplicate id was stored, while preserving `previousLocationIds` for audit.
- Public/patron search hides merged records. Master Admin can still see merged/deleted records in admin cleanup tools.

This is a soft consolidation workflow. It does not hard-delete ShoutOut history, guest list history, profile ownership, audit logs, or club records.

## Public Profile Language

Settings > My Profile now includes:

- Preferred language.
- Public Profile Language: preferred/original language or English version.
- English Bio Translation field.
- Translation status metadata: `provided` or `ai-ready-not-live`.

When live AI translation is configured later, it must run through Firebase AI Logic or a Cloud Functions proxy. The frontend must not expose AI API keys. FLOQR, ShoutOut, Mingl, and Bata must never be translated or altered.

## Security And Rollback

New rules cover user-owned notification preferences, prompt history, template variants, assistant sessions/messages, and template background storage. Public variants are searchable. Private variants and private prompts remain private. Public prompts are searchable only when the patron explicitly shares the prompt and makes the variant public.

The v28.64 package does not loosen Firestore rules. It keeps the v28.59 Firestore and Storage rules versions, keeps the optional Mingl participant-query guidance, and adds natural-language crawl planning plus required-datapoint review under Master Admin > AI Crawling. If v28.59 rules have not been published yet, publish both files in Firebase Console before trusting the live smoke-test result.

Post-install rules testing:

1. Publish `firestore.rules` in Firebase Console after uploading this package.
2. Publish `storage.rules` in Firebase Console > Storage > Rules after uploading this package.
3. Sign in as Master Admin.
4. Open Master Admin > Diagnostics.
5. Click `Run Package Install Diagnostics`.
6. Click `Run Rules Smoke Test`.
7. Confirm the smoke test creates a saved `aiDiagnosticsReports` record and shows `Pass` for the app-required Firestore collections, Mingl/chat queries, and Storage paths.
8. Click `Export Diagnostics TXT` to download a text report with failure reasons and a copy/paste fix prompt.

The top of `firestore.rules` should show:

```js
// FLOQR FIRESTORE RULES VERSION: v29.02
// EXPECTED DEPLOYED RULES VERSION: v29.02 or newer
```

If Firebase Console does not show that note near the top of the rules editor, the deployed Firestore rules are not updated to this package.

The top of `storage.rules` should show:

```js
// FLOQR STORAGE RULES VERSION: v29.02
// EXPECTED DEPLOYED STORAGE RULES VERSION: v29.02 or newer
```

If Firebase Console Storage Rules does not show that note near the top, the deployed Storage rules are not updated to this package.

Master Admin > Diagnostics now also shows `Firebase Rules Smoke Test` with:

- Expected Firestore rules version.
- Current diagnostics package version.
- Whether the installed package's `firestore.rules` file contains the expected rules-version note.
- Whether the latest live Firestore/Storage compatibility smoke test passed.
- Overall rules status.
- Plain-English meaning of the result.
- Failed rule checks with suggested fixes.
- A copyable Codex fix prompt.

Because browser code cannot read Firebase Console's deployed rules text directly, the live proof is the smoke test: it attempts the same signed-in reads, writes, query patterns, and uploads the app needs.

The rules smoke test verifies signed-in allowed operations for authentication/profile save, public discovery reads, ShoutOut records, guest list records, Mingl/chat participant queries, AI diagnostics/discovery/search collections, template variants, notification preferences, and Storage media paths. It does not impersonate another user, so it cannot prove cross-user denial rules from the browser.

For v28.70, Firestore rules must include `FLOQR FIRESTORE RULES VERSION: v28.70-duplicate-alias-rules` and the `clubLocationAliases/{aliasId}` rule. That alias collection lets Master Admin merge duplicate club records without deleting historical data.

Plain meaning for common results:

- `Package firestore.rules note = Pass` means the uploaded package file contains the expected rules-version note.
- `Live deployed rules compatibility = Failed` means Firebase Console's currently deployed rules denied one or more live app operations.
- `Overall rules status = Failed` means the app should not be considered rules-ready until the live smoke test passes.
- The usual fix is to publish `firestore.rules` and/or `storage.rules` in Firebase Console, rerun `Run Rules Smoke Test`, then use `Export Diagnostics TXT` if anything still fails.
- A Mingl participant query compatibility result can show `Soft Fail` if Firebase denies the optional `participants array-contains currentUser.uid` query but deterministic participant document reads pass. This is an optional compatibility check, not a blocking Mingl failure.
- Do not loosen Firestore rules broadly to make the optional Mingl participant query pass. Keep deterministic Mingl participant reads as the supported safe path; never allow all signed-in users to list `minglConnections`.
- Historical failed `aiDiagnosticsReports` remain in the TXT export for reference, but only the current package's rules smoke test is counted as the live rules status.

If the rules smoke test fails on `template-backgrounds/...` or `shoutouts/...` with `storage/unauthorized`, publish `storage.rules` in Firebase Console > Storage > Rules. The package rules allow signed-in users to upload/read/delete their own ShoutOut media, profile media, and template background paths. Upload/create/update still checks owner, size, and content type; delete checks owner because Firebase Storage delete requests do not include `request.resource`.

If onboarding shows `Missing or insufficient permissions` while saving the profile, publish `firestore.rules` in Firebase Console > Firestore Database > Rules. The package rule must include:

```js
match /users/{userId} {
  allow create: if isSelf(userId);
  allow read: if signedIn();
  allow update: if isSelf(userId);
  allow delete: if false;
}
```

Then open Master Admin > Diagnostics > Run Rules Smoke Test and confirm `Firestore: users/{uid} profile save path` shows `Pass`.

Existing profile data safety:

- If FLOQR cannot read `users/{uid}`, the user stays on the landing screen and sees a rules message. The app does not open the create-profile form.
- If a profile already exists, onboarding save uses merge and preserves existing populated fields when the form field is blank.
- Existing `createdAt` values are not replaced.
- For an already registered user such as `bans.don@gmail.com`, publish the Firestore rules first, then sign in again. Do not delete or recreate their user document.

`Market Language Plan` means: tell FLOQR where to search, what language to search in, which cities matter, and what to look for.

Simple format:

```text
Country or market | language(s) | cities | what to search for
```

Example:

```text
Spain | Spanish, Catalan | Barcelona, Madrid, Ibiza | Latin nights, rooftop bars, beach clubs, resale tickets
United Arab Emirates | Arabic, English | Dubai | rooftop lounges, Arabic music DJs, comedy shows, tickets
```

Rollback plan:

1. Set all FLOQR AI flags in `shared-data.js` to false.
2. Remove the new AI script tags from `index.html`, `patron-portal.html`, and `master-admin.html` if needed, including `ai-diagnostics-service.js`.
3. Keep existing ShoutOut, Mingl, Bata scaffolding, guest list routing, local search, and display files unchanged.
4. Revert Firestore/Storage rule additions only if the new collections are not being used.

Test plan:

- Load the app with all AI flags false.
- Search clubs/events with local fallback queries such as `hiphop clubs in Barcelona`, `DJs playing Afro Beats tonight`, and `comedy shows`.
- Open Mingl and search public profiles only.
- Save AI Notification Preferences in Settings.
- Create a private ShoutOut template variant and confirm it appears only under My ShoutOut Templates.
- Create a public variant and confirm it appears in Community Templates and Public Sharing.
- Upload a photo and preview media filters.
- Deploy `aiEnhanceShoutOutMedia` with `GEMINI_API_KEY`, then refresh Master Admin > Diagnostics and confirm `ShoutOut: Media AI panel` changes from Soft Fail to Pass.
- Upload a photo, choose an enhancement, click `Use Enhanced`, submit, and confirm Firestore saves `enhancedMediaUrl`, `enhancedMediaStoragePath`, `aiEnhancementProvider: "gemini"`, and `selectedMediaVersion: "enhanced"`.
- Confirm Firebase Storage contains the original image under `shoutouts/{uid}/{reference}/original/` and the Gemini image under `shoutouts/{uid}/{reference}/enhanced/`.
- Try a video longer than 7 seconds and confirm the user is warned, the first 7 seconds are selected, trim metadata is saved, and the display loops only that first 7-second window.
- Submit a text-only ShoutOut and a media ShoutOut.
- Approve a ShoutOut from club admin and confirm selected media/background render on display.
- Review the discovery queue under Master Admin > AI Crawling, approve a queue item, soft delete a listing, and restore it.
- On Master Admin > AI Crawling, enter `search for all clubs playing hip hop and EDM in Paris, Marseille, Monaco, St. Tropez, France`, click `Build Search Plan`, and confirm eight search jobs are shown.
- Click `Create Crawl Review Records` and confirm the created review cards show name, description, address, phone, website/source, ticket link, city/country, categories, genres, missing required datapoints, and source-search links.
- Paste an Eventbrite source URL and copied page details into Source Detail Extraction, click `Extract Source Details`, and confirm title/date/time/address/source fields are parsed into the preview.
- Paste `https://www.ticketmaster.com/search?q=comedy+shows` into Source Detail Extraction and confirm FLOQR labels it as a search-results page, explains that one specific event/detail page is required, and blocks saving it as an approvable record.
- Confirm Source Detail Extraction and each new crawl review card show both `Raw crawled/input data` and `Parsed data used by FLOQR`.
- Click `Save Extracted Review Record` and confirm the new record appears in the discovery queue.
- Try approving a crawl review record with missing address/phone and confirm approval is blocked with a clear missing-datapoint message.
- Open Master Admin > Diagnostics and confirm the feature matrix renders with Pass/Soft Fail/Failed/TBI counts.
- Click Run Package Install Diagnostics and confirm v28.44 through v28.79 package marker checks run, including Gemini media editing backend, frontend, diagnostics, rules markers, diagnostics signal-cleanup markers, optional participant query compatibility markers, ShoutOut template/media layout markers, and package hygiene markers.
- Click Run Rules Smoke Test and confirm temporary Firestore docs, participant queries, Storage images, and Storage video placeholders are created/read/cleaned up.
- Confirm the Firebase Rules Smoke Test status panel shows the expected rules version and overall rules status.
- Click Export Diagnostics TXT and confirm a `floqr-diagnostics-*.txt` file downloads with failure reasons and a `COPY/PASTE FIX PROMPT` section.
- Confirm the Firebase Rules Smoke Test panel shows plain-English meaning, suggested fixes, and a Copy Fix Prompt button.
- Confirm `Firestore: users/{uid} profile save path` passes before testing new-user onboarding.
- Open Master Admin > AI Crawling, save crawler schedule criteria, create crawl review records, and confirm new `aiCrawlRuns` and pending `aiDiscoveryQueue` records appear.
- Confirm AI Crawling analytics show raw collected record counts, consolidated clubs/events, address conflicts, top cities/countries, top genres/tags, sources, star ratings, and market gaps.
- Generate AI Crawler Profile Import JSON, save import drafts, copy a Club Admin import link, and confirm the Club Admin public profile editor pre-fills missing fields without auto-saving.
- Save a patron public profile with preferred/original language mode, then save again with English version mode and confirm the preview switches bio source.

- Fix package. `-f` means this release corrects upload/deployment behavior from the previous package.
- Adds root-level copies of the Firestore rebrand migration page and script so the migration can be uploaded without creating a `migrations` folder manually.
- Fixes the root fallback migration page so it loads `styles.css`, `firebase-config.js`, and `shared-data.js` from the correct root path.
- Keeps old README and rollback history compressed inside the package instead of leaving dozens of rollback files loose at the upload root.
- Historical README and rollback files are stored in `readme-rollback-history-through-v28.42-f.zip` inside this package.
- Keeps the original `migrations/` folder path for deployments that support folder upload.
- Adds a Master Admin `Patron Diagnostics` tab.
- Adds a patron datapoint diagnostic summary for city, state/region/province, country, age, food, music, hobbies, travel, events, beverages, and meeting preferences.
- Adds a Master Admin overlap report showing patron pairs with 2 or more common datapoints.
- Adds an all-patron datapoint table for troubleshooting Mingl matching and profile completeness.
- Fixes the Mingl `Location` datapoint so it displays city, state/region/province, and country.
- Updates Mingl contextual matching and profile summaries to include state/region/province fields.
- Centers the FLOQR parent logo at the top of ShoutOut/Mingl product landing pages and left-aligns the feature logo below it.
- Fixes product landing page branding so FLOQR remains visible as the parent platform and ShoutOut/Mingl remain visible as feature logos.
- ShoutOut landing now shows both the FLOQR logo and the ShoutOut logo instead of replacing FLOQR.
- Mingl landing uses the same parent/feature logo stack for visual consistency.
- Restores Google and Microsoft authentication to the known-good popup-first flow, with redirect used only as a popup-blocked fallback.
- Adds `images/shoutout-logo.svg` and uses it as the ShoutOut feature logo.
- Tightens the ShoutOut landing layout so the logo, heading, copy, and action buttons follow a clean left-to-right/down page flow and do not overflow the screen.
- Keeps the `migrations/firestore-rebrand-jadz-to-floqr-v28.31-f.html` migration page in the full package and adds a root fallback at `firestore-rebrand-jadz-to-floqr-v28.31-f.html`.
- Adds a Patron Portal ShoutOut diagnostic tool for modified ShoutOuts that appear stuck or in limbo.
- Adds a `Resubmit for Approval` action after modifying a pending ShoutOut.
- Enlarges and left-aligns the Mingl landing logo, reduces the vertical gap before the landing copy, and uses the blue Mingl logo for male patron profiles.
- Updates Mingl datapoint buttons so opening one datapoint closes the previous one, and clicking outside closes all open datapoints.
- Renames Club Admin `Employees / CSR` to `Employee/Workers`.
- Expands the Employee/Workers page with worker/affiliate summary, role groups, pending worker requests, CSR designation, and promotion/outreach tool placeholders.
- Adds `role-profiles.html` as a landing/scaffold page for Club Admin, Promotion Company, Promoter, DJ, Waiter/Waitress/Bottle Girl, and CSR profile logic.
- Fixes `Modify ShoutOut` from Patron Portal > My ShoutOuts by adding an inline editor for pending ShoutOuts.
- Existing ShoutOut modification links with `ref` or `id` now auto-open the pending ShoutOut editor.
- Simplifies Mingl as a social playground landing page with the patron's main profile picture at the top.
- Adds match cards that show public patron profile photos, shared-match chips, contextual search signals, and `Let's Mingl` request actions.
- Adds profile datapoint dropdown buttons for major public profile fields: gender, music, events, travel, hobbies, food, beverages, meeting interests, and location.
- Adds a local contextual Mingl matching engine that recognizes synonyms such as girls/female, fast cars/cars/coupe, and Latina/Latin events.
- Adds Club Admin employee / CSR designation tools.
- Club admins can search approved Waiter / Waitress / Bottle Girl workers and designate them as Customer Service Representatives for a location.
- Adds `clubEmployeeDesignations` records for CSR assignments.
- Replaces the patron message composer email field with an internal recipient search field.
- Patrons can send internal support messages to Club Admins or designated CSRs.
- Approved role members can still use internal direct messaging according to the existing role policy.
- Message documents now store selected recipient UID/email/name/type and location context when available.
- Mingl 3 data-point profile matching now uses contextual/fuzzy text matching rather than exact text equality only.
- Updates the welcome/sign-in page description to mention worldwide entertainment booking, live ShoutOuts, and Mingl.
- Removes the redundant welcome/sign-in status text at the bottom of the welcome card.
- Keeps the welcome/sign-in FLOQR logo rendering fix from v28.31-f.
- Fixes the Mingl landing page so it shows only the Mingl logo, enlarged to replace the duplicate `MINGL` text.
- Updates the Mingl landing copy to: `Find friends or people with similar interest to Mingl with.`
- Filters Mingl discovery to public profiles only.
- Requires at least 3 matching profile data points before a public patron appears in Mingl discovery.
- Requires a profile photo for Mingl discovery and uses gallery media or the account profile photo as the card image.
- Adds profile data fields for food choices and favorite beverage choices, with sample defaults for testing.
- Keeps the v28.31-f browser-based Firestore migration tool for existing `clubLocations` documents.
- Migration path remains `migrations/firestore-rebrand-jadz-to-floqr-v28.31-f.html`.
- The migration scans `clubLocations` and replaces `Jadz AdCo`, `Jadz Ad Co`, `JADZ ADCO`, and `JADZ AD CO` with `FLOQR`.
- The migration previews changes first, downloads a rollback JSON backup, then applies updates.
- The migration page also supports rollback from the downloaded backup JSON.
- Updates Firestore rules package with a `clubEmployeeDesignations` collection block.
- Rebrands the company/platform layer to `FLOQR`.
- Adds FLOQR logo assets under `images/`; the welcome/sign-in page uses `images/floqr-color.png`.
- Adds an independent ShoutOut landing page before the ShoutOut venue search.
- Adds `Mingl` as the social/chat product button on Screen 2 after `Throw a ShoutOut`.
- Adds an independent Mingl landing page with Mingl logo, contextual patron search, Mingl requests, Mingl Back acceptance, and Mingl Chat.
- Renames visible `Chats` surfaces to `Mingl` / `Mingl Chat` where patrons see the feature.
- Adds optional `Gender` profile data so Mingl can select gender-aware Mingl logo assets where that profile value exists.
- Preserved technical URLs, Firebase authorized-domain guidance, internal function names, existing email domains, and GitHub Pages URLs so authentication and deployment do not break.
- Preserved v28.27-f Storage Rules behavior, including signed-in-only profile media reads.
- Includes a preview-only coupe/car ShoutOut direction in `previews/`; this is not yet wired into the live template picker.
- Bumped active cache-busting query strings to `v=28.43-f`.

Firebase / Firestore / Storage impact:

- Firebase config: no changes.
- Firestore rules: consolidated rules are included as `firestore.rules`; v28.43-f keeps the v28.34-nf `clubEmployeeDesignations` block. Pre-v28.34 rules are preserved as `firestore-rules-before-v28-34-nf.txt` for rollback.
- Firestore indexes: none added.
- Storage rules: preserves the consolidated signed-in profile media `storage.rules` from v28.27-f.
- Database migration: optional but included from v28.31-f. Run the migration tool only if existing Firestore `clubLocations` documents still contain old company branding.

Install / upload steps:

1. Extract `shoutoutwepp,vers-28.43-f-full-package.zip`.
2. Upload the extracted web files to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

3. Replace existing files.
4. Commit with:

```text
Upload v28.43-f FLOQR migration root fallback package
```

5. Wait 1-3 minutes for GitHub Pages to publish.
6. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.43-f
```

Firestore migration steps:

1. Upload the package first.
2. Open:

```text
https://jadzadco.github.io/shoutout-demo/migrations/firestore-rebrand-jadz-to-floqr-v28.31-f.html?v=28.43-f
```

If the `migrations` folder was not uploaded or the folder URL returns 404, use the root fallback:

```text
https://jadzadco.github.io/shoutout-demo/firestore-rebrand-jadz-to-floqr-v28.31-f.html?v=28.43-f
```

3. Sign in with an approved admin email.
4. Click `Preview Changes`.
5. Click `Download Rollback Backup` and keep the JSON file.
6. Click `Apply Migration`.
7. Re-open the app and confirm Firestore-backed locations now show `FLOQR`.

Manual test checklist:

1. Open the welcome/sign-in page and confirm the FLOQR logo appears at a readable size.
2. Confirm the welcome copy says: `Search and book entertainment and nightlife events worldwide or send a live ShoutOut to one of our ShoutOut displays or Mingl with new people, friends, and family.`
3. Open Patron Portal and confirm the title/header uses FLOQR wording.
4. Open Club Admin and Master Admin pages and confirm visible app branding uses FLOQR.
5. Search for a club/location and confirm display brand strings use `FLOQR` instead of `LEGACY BRAND`.
6. On Screen 2, confirm `Throw a ShoutOut` opens the ShoutOut landing page and `Start ShoutOut` continues to location search.
7. On Screen 2, confirm `Mingl` opens the Mingl landing page.
8. Confirm the Mingl landing page shows only the logo, not duplicate `MINGL` text.
9. Confirm the Mingl landing page copy says `Find friends or people with similar interest to Mingl with.`
10. Search Mingl by city, music, travel, hobbies, food choices, beverage choices, or username.
11. Confirm only public profiles with a profile/account photo and at least 3 matching profile data points appear.
12. With two test patron accounts, send a Mingl request from one account, Mingl Back from the other account, then confirm Mingl Chat opens and sends messages.
13. Open Patron Portal > My ShoutOuts and confirm `Modify ShoutOut` opens the inline editor for a pending ShoutOut.
14. Save a ShoutOut edit and confirm the pending ShoutOut list updates.
15. Search Mingl with contextual text such as `girls interested in fast cars and Latina events`.
16. Confirm Mingl shows the patron's main picture, match photos, shared-match chips, and datapoint dropdown buttons.
17. Confirm `Let's Mingl` sends a Friend or Mingl Request, and `Open Mingl Chat` appears only when both patrons Mingl back.
18. Open Club Admin > Employee/Workers, search approved workers/affiliates, confirm role summaries and pending worker requests render, and designate a hospitality worker as CSR.
19. Open Patron Portal > Messages and confirm Recipient Search lists Club Admin and CSR recipients, not a free-form email field.
20. Send a patron support message to a Club Admin or CSR and confirm it appears as an internal message.
21. Submit a test ShoutOut and confirm System Message behavior still works.
22. Test profile media upload and confirm Storage Rules behavior still works.
23. Open the migration page, preview `clubLocations`, download backup, and apply only if old branding appears.
24. Open `role-profiles.html?v=28.43-f` and confirm the role/profile landing scaffold loads.
25. Open Master Admin > Patron Diagnostics and confirm the patron datapoint table and 2+ common datapoint report render.
26. Confirm rollback file `ROLLBACK-V28-40-nf.md` is kept with the package.

Rollback summary:

- Code rollback: revert the GitHub commit or upload the previous known-good package, such as `shoutoutwepp,vers-28.39-f-full-package.zip`, `shoutoutwepp,vers-28.38-f-full-package.zip`, or stable `shoutoutwepp,vers-28.22-s-full-package.zip`.
- Firestore rules rollback: remove the `clubEmployeeDesignations` block or replace live Firestore rules with `firestore-rules-before-v28-34-nf.txt`.
- Storage rules rollback: no new Storage Rules change beyond v28.27-f.
- Database rollback: use the backup JSON downloaded from the v28.31-f migration page and click `Apply Rollback JSON`.
- New worker/CSR test data rollback: delete only test documents from `clubEmployeeDesignations` and remove test `designatedCSRLocations` values from test users.
- Helper script: `rollback-v28-40-nf.ps1`.
---

# FLOQR ShoutOut v24 Admin Analytics + Master Admin Package

## Deployment

Upload/replace **all files** in this ZIP at the GitHub repository root.

Then test:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.8
```

Club admin example:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=josephine-atlanta-ga
```

Master admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html
```

## v24 Major Updates

### 1. Club Admin Portal Expanded

The existing `admin.html` is now a club/location-specific command center.

Club admins can see only the selected location from the URL:

```text
admin.html?location=josephine-atlanta-ga
```

New club admin sections:

- Dashboard
- ShoutOut Queue
- Analytics
- Advertising
- Account Reconciliation
- Reports

### 2. Account Reconciliation Page Added

The club admin now includes a prototype reconciliation page showing:

- Estimated ShoutOut gross
- FLOQR platform fee estimate
- Venue ShoutOut share estimate
- Estimated local ad share
- Pending payout
- Reconciliation status

This is currently a prototype and should later be connected to Stripe, Square, PayPal, or another payment ledger.

### 3. Club Owner Analytics Reports Added

New report cards include:

- Venue Summary
- Audience Analytics
- Music & Demand Intelligence
- Event / Reservation Funnel
- Ad Performance
- Recommended Sponsor Categories
- Exportable Reports placeholders

### 4. New Master Admin Portal Added

New files:

```text
master-admin.html
master-admin-app.js
```

Master admins can view:

- All locations
- All users
- All pending ShoutOuts
- All queues across locations
- Network reports
- Advertiser reports
- Network reconciliation
- Ticketing partner integration notes

### 5. Admin Separation

Club admin:

```text
admin.html?location=<locationId>
```

Sees only that selected location's queue and reports.

Master admin:

```text
master-admin.html
```

Sees the full FLOQR network.

### 6. Master Admin Email List Added

`shared-data.js` now includes:

```javascript
window.SHOUTOUT_MASTER_ADMIN_EMAILS = [
  "bans.don@gmail.com",
  "don.b@jadzholdings.com"
];
```

Club admins continue using:

```javascript
window.SHOUTOUT_ADMIN_EMAILS
```

## Ticketing / Affiliate Integration Notes

### Ticketmaster

Ticketmaster has a public Discovery API that can be used for event discovery, event details, venue data, artist data, images, and outbound ticket links.

Ticketmaster also has an affiliate/distribution partner ecosystem. After approval, eligible publishers may receive an onboarding guide, Impact publisher ID, API key or content tools, and access to reporting/payment tracking through Impact.

Ticketmaster's Partner API is different from the Discovery API. It is restricted to companies with official distribution relationships and can support reserve, purchase, and ticket/event retrieval workflows.

### Eventbrite

Eventbrite has a public platform/API for event management workflows, including data access, event creation, attendee/order workflows, and checkout customization. This may be easier for early event organizer integrations.

### Recommended FLOQR Integration Path

Phase 1:

```text
Use FLOQR-owned Firestore events
```

Phase 2:

```text
Add Ticketmaster Discovery API for event discovery and outbound ticket links
```

Phase 3:

```text
Apply for Ticketmaster affiliate/distribution access
```

Phase 4:

```text
Add Eventbrite API for promoter-created events and ticket workflows
```

Phase 5:

```text
Build FLOQR-owned reservation, VIP table, guest list, and ticket checkout for higher-margin venue transactions
```

## Recommended Firestore Rules Additions

Your current v23 rules should still work. For future admin separation, create these collections later:

```text
adminRoles
venueAdmins
transactions
reconciliation
adImpressions
adClicks
campaigns
ticketClicks
reservationRequests
guestListRequests
```

For now, v24 uses existing collections:

```text
users
clubLocations
events
templates
shoutouts
liveContent
```

## Current Major Features Preserved

- Patron sign-in/sign-up
- User profile completion
- Embedded splash ad images
- Main category screen
- Events / Clubs / Beach Clubs / Lounges / Lounge-Clubs / ShoutOut
- 10-second sponsored splash ads
- Multi-location venue model
- ShoutOut creation
- Admin approval workflow
- Location-specific display pages
- Xibo-compatible display page
- Firestore seeding utility

## Notes

This is still a front-end prototype. The analytics reports use available Firestore collections and estimated placeholder calculations where payment/ad event data is not yet tracked.

The next production step is to add real tracking events for:

- Category clicks
- Event clicks
- Ticket clicks
- Reservation requests
- Guest list requests
- Ad impressions
- Ad clicks
- ShoutOut payment status
- Payout records

---

# v25 Master Admin Security Update

## Summary

This package hardens the Master Admin portal.

Master Admin now requires:

1. The user email must be explicitly listed in:

```javascript
window.SHOUTOUT_MASTER_ADMIN_EMAILS
```

2. The user email domain must be one of:

```javascript
jadzadco.com
jadzholdings.com
```

3. The user must use an email-based identity. Phone-only OTP is blocked for Master Admin.

4. The user must sign in using:

```javascript
google.com
microsoft.com
```

Facebook, phone-only, anonymous, and other weaker providers are blocked for Master Admin.

5. The user email must be verified by the provider.

6. MFA must be enforced upstream by Microsoft Entra ID or Google Workspace for the allowed FLOQR corporate domains.

## Important MFA Note

Firebase client JavaScript can detect Firebase-native MFA enrollment, but Microsoft Entra ID or Google Workspace MFA is usually enforced at the identity provider before Firebase receives the login. This package enforces corporate domain, verified email, allowed provider, and explicit allow-list. Keep MFA enforced in Microsoft Entra ID / Google Workspace.

## Master Admin URL

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Practical Recommendation

Use Microsoft authentication for Master Admin and enforce MFA with Microsoft Entra Conditional Access.

Do not allow phone OTP, Facebook login, personal Gmail, personal Outlook, fake emails, or unverified identities for Master Admin access.

---

# v25.1 Admin Login, Queue, and Text Fixes

## Changes

1. Updated patron landing text:

`Search and book entertainment and nightlife events or send a live ShoutOut to one of our ShoutOut displays.`

2. Added visible Account Status and Sign out card to Master Admin after login.

3. Changed admin and master-admin authentication from popup sign-in to redirect sign-in to reduce Microsoft `auth/popup-closed-by-user` issues.

4. Kept `bans.don@gmail.com` as a temporary Master Admin exception while corporate-domain admin accounts are finalized.

5. Fixed Zebbies Garden DC / club admin queue error by removing the Firestore composite-index requirement. The app now queries by `clubLocationId` and `status`, then sorts by `submittedAt` in the browser.

## Test URLs

Patron:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.8
```

Zebbies Garden DC Admin:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Production Note

For production scale, create the Firestore composite index and restore server-side ordering. For the current prototype, client-side sorting avoids deployment friction.

---

# v25.2 Microsoft Admin Authentication Diagnostics

## Summary

This package improves Microsoft authentication handling for the Club Admin and Master Admin portals.

## Changes

1. Microsoft admin sign-in continues to use `signInWithRedirect()` instead of popup.
2. Microsoft provider now includes:
   - `tenant: "common"`
   - `prompt: "select_account"`
   - scopes: `openid`, `profile`, `email`
3. Added clearer admin error messages for:
   - `auth/popup-closed-by-user`
   - `auth/operation-not-allowed`
   - `auth/unauthorized-domain`
   - `auth/account-exists-with-different-credential`
   - invalid OAuth client configuration
4. Added Microsoft sign-in notes to:
   - `admin.html`
   - `master-admin.html`
5. Cache-busting updated to `v=28.8`.

## Critical Firebase / Microsoft Console Checklist

If Microsoft sign-in still fails, verify these items:

### Firebase Console

Go to:

```text
Firebase Console > Authentication > Sign-in method > Microsoft
```

Confirm:

- Microsoft provider is enabled.
- Client ID is correct.
- Client Secret is correct.
- Callback / redirect URI shown by Firebase is copied.

### Microsoft Azure App Registration

Go to:

```text
Azure Portal > App registrations > Your app > Authentication
```

Add the Firebase callback URI exactly as shown in Firebase. It usually looks like:

```text
https://<your-firebase-project-id>.firebaseapp.com/__/auth/handler
```

Also confirm:

- Supported account type allows the accounts you are testing.
- If testing personal Microsoft accounts, use "common" / personal + organizational support.
- If testing only company accounts, use the correct tenant setup.
- The client secret has not expired.

### Firebase Authorized Domains

Go to:

```text
Firebase Console > Authentication > Settings > Authorized domains
```

Confirm:

```text
jadzadco.github.io
shoutoutdemo-5b402.firebaseapp.com
shoutoutdemo-5b402.web.app
```

or your exact Firebase hosting domains are listed.

## Test URLs

Club Admin:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

---

# v25.3 Admin Authentication Unification

## Why this update exists

The patron page Google authentication was working, but the admin page began showing Microsoft popup errors and Google stopped working after redirect-only changes.

## What changed

1. Club Admin and Master Admin now use the same primary authentication behavior as the patron portal:
   - `signInWithPopup()` first
   - automatic `signInWithRedirect()` fallback only if popup is blocked, closed, or cancelled

2. This fixes the regression where admin Google stopped working while patron Google still worked.

3. Microsoft sign-in keeps the Microsoft provider settings:
   - `tenant: "common"`
   - `prompt: "select_account"`
   - scopes: `openid`, `profile`, `email`

4. Master Admin security remains:
   - Google or Microsoft only
   - phone-only blocked
   - Facebook blocked
   - approved email list required
   - corporate domain requirement remains
   - `bans.don@gmail.com` remains temporarily allowed for testing

## Test URLs

Club Admin:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Troubleshooting

If Microsoft still shows `auth/popup-blocked`, manually allow popups for:

```text
jadzadco.github.io
```

The app should then retry with redirect fallback automatically.

---

# v25.4 Admin Redirect-Only Authentication Fix

## Why this update exists

The admin pages continued to show:

```text
auth/popup-closed-by-user
```

That means the admin page was still opening a popup, or the browser was treating the provider flow as a popup-based session.

## What changed

1. Club Admin authentication is now redirect-only:
   - Google uses `signInWithRedirect()`
   - Microsoft uses `signInWithRedirect()`
   - Facebook uses `signInWithRedirect()` for club admin only

2. Master Admin authentication is now redirect-only:
   - Google uses `signInWithRedirect()`
   - Microsoft uses `signInWithRedirect()`
   - Facebook remains unavailable for Master Admin

3. Popup-based admin login is removed from admin pages.

4. Patron login is unchanged.

## Test URLs

Club Admin:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Important

After uploading, do a hard refresh or open the URL in an incognito/private window so the browser does not use cached `admin-app.js`.

---

# v25.5 Master Admin Email Allow-List Only

## Why this update exists

The Master Admin page was working with Google, but the corporate-domain restriction added unnecessary complexity during the prototype phase.

## What changed

1. Domain enforcement is now disabled by default:

```javascript
window.SHOUTOUT_MASTER_ADMIN_ENFORCE_DOMAINS = false;
```

2. Master Admin access is still protected by:

```javascript
window.SHOUTOUT_MASTER_ADMIN_EMAILS
```

Only explicitly listed emails can access Master Admin.

3. Master Admin still requires an approved provider:

```javascript
google.com
microsoft.com
```

4. Phone-only login and Facebook login remain blocked for Master Admin.

5. `bans.don@gmail.com` continues to work as a Master Admin as long as it remains listed in `SHOUTOUT_MASTER_ADMIN_EMAILS`.

## Current Recommended Development Policy

Use explicit email allow-list only:

```javascript
window.SHOUTOUT_MASTER_ADMIN_EMAILS = [
  "bans.don@gmail.com",
  "don.b@jadzholdings.com"
];
```

## Production Recommendation

Later, replace JavaScript-based admin authorization with a Firestore `adminRoles` collection or Firebase custom claims.

Recommended future model:

```text
adminRoles/{uid}
  role: "masterAdmin"
  email: "admin@jadzadco.com"
  allowedLocations: ["*"]
  mfaRequired: true
```

## Test URL

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

---

# v25.6 Admin Popup Authentication Alignment

## Why this update exists

Google authentication works on the patron page using a popup. The admin pages were changed to redirect during troubleshooting, but you requested Microsoft/admin authentication to behave identically to Google.

## What changed

1. Club Admin Google uses:

```javascript
auth.signInWithPopup(new firebase.auth.GoogleAuthProvider())
```

2. Club Admin Microsoft uses:

```javascript
auth.signInWithPopup(new firebase.auth.OAuthProvider("microsoft.com"))
```

3. Master Admin Google uses popup sign-in.

4. Master Admin Microsoft uses popup sign-in.

5. Redirect-only admin authentication was removed.

6. Patron login remains unchanged.

7. Master Admin domain enforcement remains disabled for development.

8. Master Admin remains protected by explicit email allow-list:

```javascript
window.SHOUTOUT_MASTER_ADMIN_EMAILS
```

## Microsoft Provider Settings

The Microsoft provider now uses a simpler popup-friendly configuration:

```javascript
const p = new firebase.auth.OAuthProvider("microsoft.com");
p.setCustomParameters({ prompt: "select_account" });
p.addScope("openid");
p.addScope("profile");
p.addScope("email");
```

## Test URLs

Club Admin:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Important Browser Note

Because popup sign-in is now used again, make sure popups are allowed for:

```text
jadzadco.github.io
```

If Microsoft still fails while Google works, the issue is likely Microsoft provider-specific, not the page flow.

---

# v25.7 Master Admin Load Fix

## Why this update exists

The Master Admin page was stuck on:

```text
Loading master admin app...
```

This usually means `master-admin-app.js` failed before completing initialization.

## What changed

1. Rebuilt `master-admin-app.js` cleanly to remove broken remnants from prior domain enforcement edits.
2. Domain enforcement is disabled during development.
3. Master Admin access is controlled by `SHOUTOUT_MASTER_ADMIN_EMAILS`.
4. Google/Microsoft provider checks remain active.
5. Phone-only and Facebook Master Admin access remain blocked.
6. `bans.don@gmail.com` works as Master Admin if listed in `SHOUTOUT_MASTER_ADMIN_EMAILS`.

## Test URL

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Production Note

Later, move Master Admin roles to Firestore `adminRoles` or Firebase custom claims.

---

# v25.8 Microsoft Redirect Fallback / Popup-Closed Fix

## Why this update exists

Microsoft authentication continued to produce:

```text
auth/popup-closed-by-user
```

even after browser popups were allowed.

This usually means the provider flow is still being interrupted or the Microsoft OAuth popup is being closed before Firebase receives the final credential.

## What changed

1. Google sign-in still uses popup behavior.
2. Microsoft sign-in now uses full-page redirect behavior on both:
   - Club Admin
   - Master Admin
3. `auth.getRedirectResult()` was added back to process the returning Microsoft login result.
4. Master Admin domain enforcement remains disabled during development.
5. Master Admin is still protected by `SHOUTOUT_MASTER_ADMIN_EMAILS`.

## Why Microsoft is different from Google

Google popup works in your patron page. Microsoft OAuth can behave differently in Chrome because of account picker behavior, cross-site cookie policies, tenant/account-type prompts, and provider redirect handling.

Using redirect for Microsoft avoids popup closure entirely.

## Test URLs

Club Admin:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Important

After upload, test in an incognito/private window or hard refresh with Ctrl+F5.

---

# v25.9 Admin Auth Matched to Patron Auth

## Why this update exists

Microsoft redirect completed MFA but returned to the app without an authenticated Firebase user. Firebase documents that redirect sign-in can fail on browsers that block third-party storage when the app is served from a different domain than the Firebase Auth helper domain.

## What changed

1. Club Admin Google/Microsoft/Facebook now use popup sign-in, matching the patron page.
2. Master Admin Google/Microsoft now use popup sign-in, matching the patron page.
3. Microsoft provider config now matches the patron page:
   - `new firebase.auth.OAuthProvider("microsoft.com")`
   - `p.setCustomParameters({prompt:"select_account"})`
   - no extra tenant/scopes
4. Redirect handling was removed from admin/master admin.
5. Added `auth-debug.html` and `auth-debug.js` to test Firebase provider sign-in without admin role checks.

## Diagnostic URL

Use this first if Microsoft still fails:

```text
https://jadzadco.github.io/shoutout-demo/auth-debug.html?v=28.8
```

If Microsoft fails on `auth-debug.html`, the issue is provider/browser/Firebase configuration, not the admin role logic.

## Test URLs

Club Admin:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Production recommendation

For Microsoft redirect sign-in on GitHub Pages, Firebase recommends one of the redirect best-practice options, such as using Firebase Hosting/custom auth domain or proxying the auth helper path, because redirect sign-in relies on a Firebase Auth helper iframe that can be affected by third-party storage restrictions.

---

# v26 Guest List + Promoter Referral System

## Major Additions

### Guest List Intake

New files:

```text
guest-list.html
guest-list-app.js
```

Supports:

- Club/location selection
- Event/day selection
- Required promoter/promoting group selection
- Guest name, phone, email, party size, notes
- Firestore submission to `guestListRequests`

Example:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=zebbies-garden-washington-dc&v=28.8
```

### Promoter Admin Panel

New files:

```text
promoter-admin.html
promoter-admin-app.js
```

Reports include:

- Patron app signup referrals
- Guest list referrals
- Total referred guests
- Estimated promoter credit
- Referrals by club
- Recent guest list requests

Supported reporting periods:

- Daily
- Weekly
- Biweekly
- Monthly
- 6 months
- 1 year
- 2 years
- 5 years

Example:

```text
https://jadzadco.github.io/shoutout-demo/promoter-admin.html?v=28.8
```

### Club Admin Updates

Club Admin now includes:

```text
Guest Lists / Promoters
```

Club admins can view guest list and promoter data linked to their club/location.

### Master Admin Updates

Master Admin now includes:

```text
Promoters
```

Master admins can view network-level promoter and guest list data.

### Promoter Registry

`shared-data.js` now includes:

```javascript
window.SHOUTOUT_PROMOTERS
window.SHOUTOUT_PROMOTER_ADMINS
```

### Patron Signup Referral Tracking

If a patron arrives with:

```text
?promoter=<promoterId>
```

the app can store:

```text
referredByPromoterId
```

on profile completion.

## Firestore Rules Needed

Add:

```javascript
match /guestListRequests/{id} {
  allow create: if request.auth != null;
  allow read, update, delete: if request.auth != null;
}
```

## Test URLs

Guest List - Zebbies DC:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=zebbies-garden-washington-dc&v=28.8
```

Guest List - ShâÃ¢â¬â¤ko Barcelona:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=shoko-barcelona-spain&v=28.8
```

Promoter Admin:

```text
https://jadzadco.github.io/shoutout-demo/promoter-admin.html?v=28.8
```

Club Admin - Zebbies DC:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

## Access Intent

- Promoter admin sees assigned promoter data.
- Club admin sees guest-list/promoter data linked to that club.
- Master admin sees network-wide data.

## Future Production Recommendation

Move access control into:

```text
adminRoles
promoters
promoterAdmins
promoterPayouts
guestListCheckIns
```

or Firebase custom claims.

---

# v28 Legal Guest Lists + Protected Translation Terms

## New in v28

1. Guest list primary guest now uses:
   - First Name
   - Last Name
   - Full Name

2. The form includes a required legal-name confirmation:

```text
I confirm the First Name and Last Name for me and my invitees exactly match the government-issued photo IDs that will be presented at venue entry.
```

3. Additional invitees are now supported.

Patrons can:
- Add invitees manually
- Add accepted app friends later from the `friendships` collection

4. Guest list records now store:

```text
primaryGuest
additionalGuests
firstName
lastName
fullName
totalGuestCount
legalNameConfirmed
```

5. Translation policy added.

Protected terms must never be translated:

```text
ShoutOut
FLOQR
FLOQR Holdings
Superstar
Big Baller
Baller
Diva
Money Spender
Bruv
```

Examples:

```text
French: Envoyer un ShoutOut
German: Einen ShoutOut senden
Italian: Invia un ShoutOut
Spanish: Enviar un ShoutOut
```

6. New reference page:

```text
translation-policy.html
```

## Firestore Rules Needed

Add:

```javascript
match /guestListRequests/{id} {
  allow create: if request.auth != null;
  allow read, update, delete: if request.auth != null;
}

match /friendships/{id} {
  allow read, write: if request.auth != null;
}

match /friendRequests/{id} {
  allow read, write: if request.auth != null;
}
```

## Test URLs

Guest List âÃ³ÎÃ©Â¼ÎÃÂ¥ Zebbies Garden DC:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=zebbies-garden-washington-dc&v=28.8
```

Guest List âÃ³ÎÃ©Â¼ÎÃÂ¥ ShâÃ¢â¬â¤ko Barcelona:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=shoko-barcelona-spain&v=28.8
```

Promoter Admin:

```text
https://jadzadco.github.io/shoutout-demo/promoter-admin.html?v=28.8
```

Club Admin âÃ³ÎÃ©Â¼ÎÃÂ¥ Zebbies Garden DC:

```text
https://jadzadco.github.io/shoutout-demo/admin.html?location=zebbies-garden-washington-dc&v=28.8
```

Master Admin:

```text
https://jadzadco.github.io/shoutout-demo/master-admin.html?v=28.8
```

Translation Policy:

```text
https://jadzadco.github.io/shoutout-demo/translation-policy.html?v=28.8
```

# Comprehensive Testing Plan

## A. Upload / Cache Test

1. Upload all package files to GitHub Pages.
2. Open each page with `?v=28.8`.
3. Hard refresh with Ctrl+Shift+R.
4. Confirm no page is stuck on `Loading...`.

## B. Guest List Intake Test

1. Open:

```text
guest-list.html?location=zebbies-garden-washington-dc&v=28.8
```

2. Sign in with Google.
3. Confirm First Name and Last Name auto-fill from profile or Google display name.
4. Select Event/Day.
5. Select Promoter / Promoting Group.
6. Add one manual invitee.
7. Confirm Party Size updates from 1 to 2.
8. Try submitting without legal-name confirmation; submission should fail.
9. Check legal-name confirmation.
10. Submit.
11. Confirm receipt shows:
   - Reference
   - Club
   - Event / Day
   - Promoter
   - Primary Guest
   - Additional Invitees
   - Party Size
   - Pending status

## C. Firestore Guest List Record Test

In Firebase Console, check:

```text
guestListRequests
```

Confirm record includes:

```text
primaryGuest.firstName
primaryGuest.lastName
primaryGuest.fullName
additionalGuests[]
totalGuestCount
legalNameConfirmed: true
promoterId
clubLocationId
submittedByUid
```

## D. Club Admin Guest List / Promoter Test

1. Open:

```text
admin.html?location=zebbies-garden-washington-dc&v=28.8
```

2. Sign in with approved admin Google account.
3. Open `Guest Lists / Promoters` tab.
4. Confirm guest list totals appear for Zebbies only.
5. Confirm promoter performance appears.
6. Confirm ShâÃ¢â¬â¤ko or Christie records do not appear on Zebbies admin.

## E. Promoter Admin Test

1. Open:

```text
promoter-admin.html?v=28.8
```

2. Sign in with an email in `SHOUTOUT_PROMOTER_ADMINS`.
3. Change report periods:
   - Daily
   - Weekly
   - Biweekly
   - Monthly
   - 6 months
   - 1 year
   - 2 years
   - 5 years
4. Confirm metrics update:
   - Patron Signup Referrals
   - Guest List Referrals
   - Total Guest Count
   - Estimated Promoter Credit

## F. Master Admin Promoter Test

1. Open:

```text
master-admin.html?v=28.8
```

2. Sign in with master admin Google account.
3. Open `Promoters` tab.
4. Confirm network-wide promoter totals appear.

## G. Translation / Protected Terms Test

1. Open:

```text
translation-policy.html?v=28.8
```

2. Confirm examples show:

```text
Envoyer un ShoutOut
Einen ShoutOut senden
Invia un ShoutOut
Enviar un ShoutOut
```

3. Use browser auto-translate to French, German, or Italian.
4. Confirm `ShoutOut` remains visible as `ShoutOut`.

## H. Regression Test

Confirm these still work:

- Patron login
- Patron profile completion
- ShoutOut submission
- Club admin ShoutOut queue
- Approve and push live
- Display URL per location
- Master admin dashboard

## Known Limitation

Friend request approval, inbox, real-time chat, and true end-to-end encrypted chat are not fully implemented in v28. v28 prepares guest-list invitee data structures and friend-based invitee selection for the future `friendships` collection.

---

# v28 Guest List Routing Fix

## What changed

1. The patron portal now routes **Join Guest List** actions to:

```text
guest-list.html
```

instead of the default ShoutOut flow.

2. Guest list links preserve the selected location:

```text
guest-list.html?location=<clubLocationId>
```

3. Promoter referral links are preserved when present:

```text
guest-list.html?location=<clubLocationId>&promoter=<promoterId>
```

## Patron Access URL

Patrons access their portal here:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.8
```

## Guest List Direct URLs

Zebbies Garden DC:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=zebbies-garden-washington-dc&v=28.8
```

ShâÃ¢â¬â¤ko Barcelona:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=shoko-barcelona-spain&v=28.8
```

Christie Cannes:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=christie-cannes-france&v=28.8
```

## Test

1. Open patron portal.
2. Sign in.
3. Choose Clubs.
4. Select a venue.
5. Click **Join Guest List**.
6. Confirm that the app opens `guest-list.html` and not the ShoutOut editor.

---

# v28 Patron Profile Menu + Editable Patron Portal

## Changes

1. Patron status/profile menu now includes:

```text
My Profile
Member Level
Messages (new/total)
Chats (new/total)
```

2. New page:

```text
patron-portal.html
```

3. Patrons can edit:

```text
First Name
Last Name
Display Name
Phone Number
City
Country
Preferred Language
Instagram Handle
X Handle
```

4. Patron portal shows:

```text
My ShoutOuts
My Guest Lists
Messages
Chats
Privacy / GDPR
```

5. Messages and chats show counts such as:

```text
Messages (5/36)
Chats (2/14)
```

## Test URL

```text
https://jadzadco.github.io/shoutout-demo/patron-portal.html?v=28.8
```

---

# v28 Patron Portal + Profile Menu Correction

## Correction

This package supersedes the prior v27.2 naming.

The requested patron-profile-menu and editable-patron-portal changes are now packaged as **v28**.

## Included v28 features

- Patron status menu includes:
  - My Profile
  - Member Level
  - Messages `(new/total)`
  - Chats `(new/total)`

- Patron portal page:
  - `patron-portal.html`

- Editable patron profile:
  - First Name
  - Last Name
  - Display Name
  - Phone Number
  - City
  - Country
  - Preferred Language
  - Instagram Handle
  - X Handle

- Patron activity sections:
  - My ShoutOuts
  - My Guest Lists
  - Messages
  - Chats
  - Privacy / GDPR

## v28 Test URLs

Patron portal:

```text
https://jadzadco.github.io/shoutout-demo/patron-portal.html?v=28.8
```

Patron home:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.8
```

# v28.4 Fix

Fixes patron expanded menu and guest-list routing. Upload all files, replace existing files, commit, then test `?v=28.8`.

Test:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.8
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=zebbies-garden-washington-dc&v=28.8
```

# v28.4 Inbox, Chat Status, ShoutOut Confirmation, and Club Service Isolation

## Includes
- Club-specific service catalog using `SHOUTOUT_LOCATION_SERVICES`
- Internal inbox notifications for ShoutOut submission/approval/rejection
- Global authenticated message/chat/notification status bar
- Simple patron message composer in Patron Portal
- ShoutOut audit collection foundation

## Install Steps
1. Extract ZIP.
2. Upload all files to GitHub repo root.
3. Replace existing files.
4. Commit: `Upload v28.4 inbox chat and service isolation`
5. Wait 1âÃ³ÎÃ©Â¼ÎÃÂ£3 minutes.
6. Test in Incognito or hard refresh.

## Test URLs
https://jadzadco.github.io/shoutout-demo/?v=28.8
https://jadzadco.github.io/shoutout-demo/patron-portal.html?v=28.8
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=zebbies-garden-washington-dc&v=28.8

## Firestore Rule Additions
```javascript
match /inboxNotifications/{id} {
  allow create, read, update, delete: if request.auth != null;
}
match /shoutoutAudit/{id} {
  allow create, read, update, delete: if request.auth != null;
}
match /chatMessages/{id} {
  allow create, read, update, delete: if request.auth != null;
}
```

# v28.4 ShoutOut Templates, Photo Upload, AI Suggestions, History, and Role Requests

## Includes
- More standard ShoutOut templates: Classic Black & White, Summer Vibes, Car Meet, Champagne, Beach, Graduation, Wedding, Sports, Luxury Gold, Corporate.
- Native phone photo upload for ShoutOuts using Firebase Storage.
- AI-style ShoutOut suggestion button.
- Past ShoutOut reuse button.
- ShoutOut audit write on submission.
- ShoutOut recommendation/history foundation.
- Role request page for Club Admin, DJ, and Promoter access.
- DJ/Promoter profile foundation for future public profiles.

## Install Steps
1. Extract ZIP.
2. Upload all files to GitHub repo root.
3. Replace existing files.
4. Commit: `Upload v28.4 storage AI templates and role requests`.
5. Configure Firebase Storage using the guide in ChatGPT response.
6. Add Firestore and Storage rules.
7. Test in Incognito with `?v=28.8`.

## Test URLs
https://jadzadco.github.io/shoutout-demo/?v=28.8
https://jadzadco.github.io/shoutout-demo/patron-portal.html?v=28.8
https://jadzadco.github.io/shoutout-demo/role-request.html?v=28.8

## Future Feature Requests Noted
- DJ public profiles with work samples.
- DJ playlist and merch sales.
- Promoter public marketing profiles.
- Club master admin approval of club service providers.
- Full AI crawler for clubs/events, routed into an admin approval queue.

# v28.5 Media, Video, Templates, and Role Request Release

## New
- Image upload from phone
- Video upload from phone
- Xibo HTML video rendering using autoplay muted loop playsinline
- Classic Black & White template
- Ferrari F8 VIP template
- Rolls-Royce Cullinan VIP template
- Summer Vibes, Champagne Gold, Neon Party templates
- Visible PHOTO/VIDEO placeholders
- ShoutOut recommendation demo section
- Role request page for Club Admin / DJ / Promoter

## Firebase Storage Rules

```javascript
rules_version = '2';

service firebase.storage {
  match /b/{bucket}/o {
    match /shoutouts/{userId}/{allPaths=**} {
      allow read: if request.auth != null;
      allow write: if request.auth != null
        && request.auth.uid == userId
        && request.resource.size < 30 * 1024 * 1024
        && (
          request.resource.contentType.matches('image/.*') ||
          request.resource.contentType.matches('video/.*')
        );
    }
  }
}
```

## Firestore Additions

```javascript
match /roleRequests/{id} {
  allow create, read, update, delete: if request.auth != null;
}
match /djProfiles/{id} {
  allow read: if true;
  allow create, update, delete: if request.auth != null;
}
match /promoterProfiles/{id} {
  allow read: if true;
  allow create, update, delete: if request.auth != null;
}
match /shoutoutRecommendations/{id} {
  allow create, read, update, delete: if request.auth != null;
}
```

## Install Steps
1. Extract ZIP.
2. Upload all files to GitHub repo root.
3. Replace existing files.
4. Commit: `Upload v28.5 media video templates`.
5. Wait 1âÃ³ÎÃ©Â¼ÎÃÂ£3 minutes.
6. Test in Incognito.

## Test URLs
https://jadzadco.github.io/shoutout-demo/?v=28.8
https://jadzadco.github.io/shoutout-demo/role-request.html?v=28.8
https://jadzadco.github.io/shoutout-demo/display.html?location=zebbies-garden-washington-dc&v=28.8

# v28.6 Media Preview Fix

## Fixes
- Single upload input only: photo OR video.
- Larger displayed media preview.
- Text overlay added to photo/video preview.
- AI recommendation selection now populates the text field and refreshes preview.
- Preview updates when text fields change.

## Install
1. Extract ZIP.
2. Upload all files to GitHub repo root.
3. Replace existing files.
4. Commit.
5. Test with:
   https://jadzadco.github.io/shoutout-demo/?v=28.8

---

# v28.7 ShoutOut Link on All Club Views

## Fix

Every club/location options screen now forces a visible:

```text
Throw a ShoutOut
```

button, even if the service catalog is missing it.

## Install

1. Extract ZIP.
2. Upload all files to GitHub repo root.
3. Replace existing files.
4. Commit.
5. Test:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.8
```

# v28.8 Hard Fix âÃ³ÎÃ©Â¼ÎÃÂ¥ ShoutOut Button on Club Options

Fixes missing `Throw a ShoutOut` button on the Club Options screen.

## Install
1. Extract ZIP.
2. Upload all files to GitHub repo root.
3. Replace existing files.
4. Commit.
5. Test:
   https://jadzadco.github.io/shoutout-demo/?v=28.8

## Verify
Open:
https://jadzadco.github.io/shoutout-demo/patron-app.js?v=28.8

Search for:
v28.8 hardcoded club option ShoutOut insertion

---

# v28.9 Codex Release âÃ³ÎÃ©Â¼ÎÃÂ¥ Clean Club Options + Contextual Search

Generated: 2026-06-23  
Package: `jadz-shoutout-v28-9-codex-contextual-search-full-package.zip`

This is a full upload package. It contains all web app files, not only changed files.

## What Changed

1. Club Options now includes a real `Throw a ShoutOut` button in `index.html`.
2. Removed the v28.7/v28.8 timer-based ShoutOut button injection patches from `patron-app.js`.
3. Added contextual/fuzzy patron search in `patron-app.js`.
4. Search now supports natural variations such as:
   - `hiphop clubs in Barcelona`
   - `hip hop clubs in Barcelona, Spain`
   - `hip-hop clubs in Barcelona Spain`
   - `Hip Hope clubs Barcelona Spain`
5. HTML cache-busting query strings were bumped from `v=28.8` to `v=28.9`.

## Files Changed In This Release

```text
index.html
patron-app.js
README.md
*.html cache-busting query strings
```

## Firebase / Firestore / Storage Impact

No Firebase project configuration changes are required for v28.9.

No Firestore collections were added or removed.

No Firestore document shapes were changed.

No Firebase Storage paths were changed.

No Firestore Security Rules or Storage Rules changes are required for this release.

Existing Firebase services still used:

```text
Firebase Auth
Firestore
Firebase Storage
GitHub Pages hosting
```

## Install / Upload Steps

1. Extract the ZIP package.
2. Open the extracted folder.
3. Upload the contents of the extracted folder to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

4. Replace the existing files in the repo root.
5. Commit with a clear message:

```text
Upload v28.9 contextual search full package
```

6. Wait 1-3 minutes for GitHub Pages to publish.
7. Test with a cache-busting URL:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.9
```

Important: do not upload the parent folder itself. Upload the files inside the package so `index.html`, `patron-app.js`, `firebase-config.js`, and the other app files remain at the repository root.

## Test URLs

Patron app:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.9
```

Barcelona ShoutOut search flow:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.9
```

Guest list direct page:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=shoko-barcelona-spain&v=28.9
```

Patron portal:

```text
https://jadzadco.github.io/shoutout-demo/patron-portal.html?v=28.9
```

Role request:

```text
https://jadzadco.github.io/shoutout-demo/role-request.html?v=28.9
```

Display page:

```text
https://jadzadco.github.io/shoutout-demo/display.html?location=shoko-barcelona-spain&v=28.9
```

## Manual Test Checklist

1. Open the patron app URL.
2. Sign in as a patron.
3. Select `Clubs`.
4. Confirm Club Options shows `Throw a ShoutOut`.
5. Click `Throw a ShoutOut`.
6. Confirm the ShoutOut location picker opens.
7. Search:

```text
hiphop
hiphop clubs in Barcelona
hip hop clubs in Barcelona, Spain
hip-hop clubs in Barcelona Spain
Hip Hope clubs Barcelona Spain
```

8. Confirm Barcelona Hip Hop-capable venues appear, including Shoko Barcelona / Shoko Barcelona Beach Club where available.
9. Pick a location.
10. Confirm the template page opens.
11. Go back and test `Join Guest List`.
12. Confirm Guest List does not route to ShoutOut templates.
13. Submit a test ShoutOut only if you want to create real Firestore/Storage records.

## Rollback Plan

### Code Rollback

Preferred rollback:

1. In GitHub, open the commit that uploaded v28.9.
2. Use GitHub's revert option, or manually upload the previous known-good package.
3. Test:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.8-rollback-test
```

Manual rollback:

1. Keep the prior package ZIP before uploading a new release.
2. If v28.9 has problems, upload the prior package contents back to the repo root.
3. Commit with:

```text
Rollback from v28.9 to previous package
```

### Firestore / Storage Rollback

This v28.9 release does not require Firestore or Storage config changes.

For future releases that change Firestore data, rules, indexes, or Storage rules:

1. Export or document the current rules before changing them.
2. Record every new collection, document field, index, and Storage path in this README.
3. Include a forward migration and rollback migration.
4. If seed data changes, keep the old seed package or a JSON export.
5. For destructive data changes, do not run them from the live app; use a reviewed admin script and keep a backup/export first.

Recommended future rollback artifacts per release:

```text
release ZIP
README.md with changed files
Firestore rules before/after
Storage rules before/after
Firestore indexes before/after
Seed/migration notes
Known-good test URL
Rollback test URL
```

## Known Limits

The contextual search is a lightweight client-side matcher. It normalizes punctuation, spacing, accents, and common genre aliases, and allows small typos. It is not yet a server-side semantic search engine.

Future upgrade path:

```text
Firestore indexed search fields
Algolia / Typesense / Meilisearch
AI-assisted search query parsing
User preference ranking
Location-aware ranking
```

---

# v28.10 Codex Release âÃ³ÎÃ©Â¼ÎÃÂ¥ Search Display Cleanup

Generated: 2026-06-23  
Package: `jadz-shoutout-v28-10-contextual-search-ui-cleanup-full-package.zip`

This is a full upload package. It contains all web app files, not only changed files.

## What Changed

1. Removed the visible dropdown filters from the Search / Choose Location page:
   - Country
   - State / Region / Province
   - City
   - Music genre
2. Kept the single contextual search box as the main search interface.
3. Updated the search page helper copy:

```text
Search naturally by city, country, venue, genre, artist, event day, or activity date.
```

4. Updated the search placeholder:

```text
Try hiphop clubs in Barcelona, Afro House in Miami, or Friday events in DC...
```

5. Bumped HTML/JS cache-busting query strings to `v=28.10`.

## Files Changed In This Release

```text
index.html
patron-app.js
README.md
ROLLBACK-V28-10.md
*.html / *.js cache-busting query strings
```

## Firebase / Firestore / Storage Impact

No Firebase project configuration changes are required for v28.10.

No Firestore collections were added or removed.

No Firestore document shapes were changed.

No Firebase Storage paths were changed.

No Firestore Security Rules or Storage Rules changes are required for this release.

## Install / Upload Steps

1. Extract the ZIP package.
2. Open the extracted folder.
3. Upload the contents of the extracted folder to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

4. Replace the existing files in the repo root.
5. Commit with a clear message:

```text
Upload v28.10 contextual search UI cleanup full package
```

6. Wait 1-3 minutes for GitHub Pages to publish.
7. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.10
```

Important: do not upload the parent folder itself. Upload the files inside the package so `index.html`, `patron-app.js`, `firebase-config.js`, and the other app files remain at the repository root.

## Test URLs

Patron app:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.10
```

Guest list direct page:

```text
https://jadzadco.github.io/shoutout-demo/guest-list.html?location=shoko-barcelona-spain&v=28.10
```

Patron portal:

```text
https://jadzadco.github.io/shoutout-demo/patron-portal.html?v=28.10
```

Role request:

```text
https://jadzadco.github.io/shoutout-demo/role-request.html?v=28.10
```

Display page:

```text
https://jadzadco.github.io/shoutout-demo/display.html?location=shoko-barcelona-spain&v=28.10
```

## Manual Test Checklist

1. Open the patron app URL.
2. Sign in as a patron.
3. Click `Throw a ShoutOut`.
4. Confirm the search page shows only one search input and no Country / State / City / Music Genre dropdown row.
5. Search:

```text
hiphop in dc
hiphop clubs in Barcelona
hip hop clubs in Barcelona, Spain
hip-hop clubs in Barcelona Spain
Hip Hope clubs Barcelona Spain
```

6. Confirm matching venues appear.
7. Pick a location.
8. Confirm the template page opens.
9. Go back and test `Join Guest List`.
10. Confirm Guest List does not route to ShoutOut templates.

## Rollback Plan

### Code Rollback

Preferred rollback:

1. In GitHub, revert the commit that uploaded v28.10.
2. Or upload the previous known-good package, such as v28.9.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.9-rollback-test
```

Manual rollback:

1. Upload the prior package contents back to the repo root.
2. Commit with:

```text
Rollback from v28.10 to previous package
```

### Firestore / Storage Rollback

This v28.10 release does not require Firestore or Storage config changes.

No database rollback is needed unless live test submissions were created manually during testing. If test ShoutOuts or guest list requests were submitted, delete only those specific test records from Firestore and any matching test media under `shoutouts/{uid}/...` in Firebase Storage.

---

# v28.11 Codex Release âÃ³ÎÃ©Â¼ÎÃÂ¥ Template Preview Cleanup

Generated: 2026-06-23  
Package: `jadz-shoutout-v28-11-template-preview-cleanup-full-package.zip`

This is a full upload package. It contains all web app files, not only changed files.

## What Changed

1. Traditional Black & White now uses a tighter red/black marquee-board direction.
2. Removed extra brand text from display preview output.
3. Removed the display footer line from preview output.
4. Added clear labels for templates that do or do not use media.
5. Added image/video placeholder templates:
   - Happy Birthday with image/video placeholder
   - Happy Anniversary with image/video placeholder
   - Happy Engagement with image/video placeholder
   - Fiance Celebration with image/video placeholder
6. Added 50/50 split layout for media templates: media on one side, ShoutOut text on the other.
7. Added a car-themed Luxury Car Celebration template direction.
8. Simplified template selection with a search box.
9. Set Traditional Black & White as the default template.
10. Bumped cache-busting query strings to `v=28.11`.

## Files Changed In This Release

```text
index.html
shared-data.js
patron-app.js
display.html
display-app.js
display.css
styles.css
README.md
ROLLBACK-V28-11.md
rollback-v28-11.ps1
```

## Firebase / Firestore / Storage Impact

No Firebase project configuration changes are required for v28.11.

No Firestore collections were added or removed.

No Firestore document shapes were changed.

No Firebase Storage paths were changed.

No Firestore Security Rules or Storage Rules changes are required for this release.

This release changes frontend display/template behavior only.

## Install / Upload Steps

1. Extract the ZIP package.
2. Open the extracted folder.
3. Upload the contents of the extracted folder to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

4. Replace the existing files in the repo root.
5. Commit with:

```text
Upload v28.11 template preview cleanup full package
```

6. Wait 1-3 minutes for GitHub Pages to publish.
7. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.11
```

## Test URLs

Patron app:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.11
```

Display preview:

```text
https://jadzadco.github.io/shoutout-demo/display.html?location=shoko-barcelona-spain&template=blackwhite&main=HAPPY%20BIRTHDAY&sub=STACY&v=28.11
```

Birthday media template preview:

```text
https://jadzadco.github.io/shoutout-demo/display.html?location=shoko-barcelona-spain&template=birthdayMedia&main=HAPPY%20BIRTHDAY&sub=CELEBRATE%20BIG&v=28.11
```

Car template preview:

```text
https://jadzadco.github.io/shoutout-demo/display.html?location=shoko-barcelona-spain&template=car&main=LUXURY%20RIDE%20CREW&sub=PULL%20UP%20CLEAN&v=28.11
```

## Manual Test Checklist

1. Open the patron app URL.
2. Sign in as a patron.
3. Search and select a location.
4. Confirm the template selection screen has a template search box.
5. Confirm Traditional Black & White is selected by default.
6. Confirm media templates are labeled as image/video placeholder templates.
7. Continue to editor.
8. Confirm the display preview no longer shows club name / FLOQR header text.
9. Confirm the display preview no longer shows the footer line.
10. Test Traditional Black & White.
11. Test one image/video placeholder template.
12. Test Luxury Car Celebration.

## Rollback Plan

### Code Rollback

Preferred rollback:

1. Revert the GitHub commit that uploaded v28.11.
2. Or upload the previous known-good package, such as v28.10.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.10-rollback-test
```

Manual rollback:

1. Upload the prior package contents back to the repo root.
2. Commit with:

```text
Rollback from v28.11 to previous package
```

Helper script:

```powershell
.\rollback-v28-11.ps1 -PreviousPackagePath "C:\path\to\previous-package.zip" -OutputPath "C:\path\to\rollback-upload"
```

The helper script prepares a rollback upload folder from a previous ZIP. It does not push to GitHub or delete live data.

### Firestore / Storage Rollback

This v28.11 release does not require Firestore or Storage config changes.

No database rollback is needed unless live test submissions were created manually during testing. If test ShoutOuts, guest list requests, or media uploads were created, delete only those test records/media.

---

# v28.12 Codex Release âÃ³ÎÃ©Â¼ÎÃÂ¥ Avatar Dropdown Link Color Fix

Generated: 2026-06-23  
Package: `jadz-shoutout-v28-12-avatar-dropdown-link-color-full-package.zip`

This is a full upload package. It contains all web app files, not only changed files.

## What Changed

1. Fixed avatar/user dropdown links so they remain white in all browser link states.
2. Added explicit CSS coverage for:
   - normal links
   - unvisited links
   - visited links
   - hover
   - active
   - focus
3. Applied the rule to both `.user-menu` and `.user-dropdown`.
4. Preserved the dropdown link layout with block display, readable spacing, and hover opacity.
5. Bumped cache-busting query strings to `v=28.12`.

## Files Changed In This Release

```text
styles.css
README.md
ROLLBACK-V28-12.md
rollback-v28-12.ps1
*.html / *.js cache-busting query strings
```

## Firebase / Firestore / Storage Impact

No Firebase project configuration changes are required for v28.12.

No Firestore collections were added or removed.

No Firestore document shapes were changed.

No Firebase Storage paths were changed.

No Firestore Security Rules or Storage Rules changes are required for this release.

This release changes frontend CSS only.

## Install / Upload Steps

1. Extract the ZIP package.
2. Open the extracted folder.
3. Upload the contents of the extracted folder to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

4. Replace the existing files in the repo root.
5. Commit with:

```text
Upload v28.12 avatar dropdown link color full package
```

6. Wait 1-3 minutes for GitHub Pages to publish.
7. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.12
```

## Manual Test Checklist

1. Open the patron app URL.
2. Sign in.
3. Open the avatar/user dropdown.
4. Confirm `My Profile`, `Messages (0/0)`, and `Chats (0/0)` are white.
5. Click one of the links.
6. Go back to the app.
7. Open the dropdown again.
8. Confirm the clicked/visited link is still white, not blue or purple.
9. Hard refresh or open incognito and repeat.

## Rollback Plan

### Code Rollback

Preferred rollback:

1. Revert the GitHub commit that uploaded v28.12.
2. Or upload the previous known-good package, such as v28.11.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.11-rollback-test
```

Helper script:

```powershell
.\rollback-v28-12.ps1 -PreviousPackagePath "C:\path\to\previous-package.zip" -OutputPath "C:\path\to\rollback-upload"
```

The helper script prepares a rollback upload folder from a previous ZIP. It does not push to GitHub or delete live data.

### Firestore / Storage Rollback

This v28.12 release does not require Firestore or Storage config changes.

No database rollback is needed.

---

# FLOQR ShoutOut v28.13 Navigation + Patron Role Request Fix

## Package

```text
jadz-shoutout-v28-13-navigation-role-request-full-package.zip
```

## What Changed

- Added a global Back button to the patron app workflow after sign-in.
- Added Back navigation to `patron-portal.html` and `role-request.html`.
- Removed the Club Admin / DJ / Promoter request link from the public search/ShoutOut page.
- Kept the access request link only inside the patron portal profile summary.
- Updated the role request script to match the current form IDs and submit the selected role request.
- Preserved the v28.12 avatar dropdown white-link fix.
- Bumped active cache-busting links and scripts to `v=28.13`.

## Firebase / Firestore / Storage Impact

No Firebase config changes.

No Firestore rules changes.

No Firestore indexes added or removed.

No Firebase Storage rules or path changes.

The role request form continues to use existing request/profile collections. No schema migration is required.

## Install / Upload Steps

1. Extract the ZIP package.
2. Upload the extracted files to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

3. Replace existing files.
4. Commit with:

```text
Upload v28.13 navigation role request full package
```

5. Wait 1-3 minutes for GitHub Pages to publish.
6. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.13
```

## Manual Test Checklist

1. Open the patron app and sign in.
2. Confirm the Back button appears after leaving the login screen.
3. Move through category, search, template, editor, and confirmation screens.
4. Confirm Back returns to the previous workflow screen.
5. Confirm the main search/ShoutOut page does not show `Request Club Admin / DJ / Promoter Access`.
6. Open `patron-portal.html?v=28.13`.
7. Confirm the profile summary still shows `Request Club Admin / DJ / Promoter Access`.
8. Open the role request page from the patron portal.
9. Confirm DJ, Promoter, and Club Admin choices are available.
10. Open the avatar dropdown and confirm My Profile, Messages, and Chats remain white, including visited links.

## Rollback Plan

Preferred rollback:

1. Revert the GitHub commit that uploaded v28.13.
2. Or upload the previous known-good package, such as v28.12.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.12-rollback-test
```

Helper script:

```powershell
.\rollback-v28-13.ps1 -PreviousPackagePath "C:\path\to\previous-package.zip" -OutputPath "C:\path\to\rollback-upload"
```

The helper script prepares a rollback upload folder from a previous ZIP. It does not push to GitHub or delete live data.

No Firestore or Storage rollback is needed for v28.13.

---

# FLOQR ShoutOut v28.14 Classic Black & White Board Text Layout

## Package

```text
jadz-shoutout-v28-14-classic-black-white-board-layout-full-package.zip
```

## What Changed

- Updated the Classic Black & White ShoutOut renderer to behave like a three-row physical cut-out letter board.
- Kept the current red/black outer sign background and white center board.
- Forces Classic Black & White text to render only inside the white board area.
- Auto-breaks birthday-style text such as `Happy Birthday D` into:

```text
HAPPY
BIRTHDAY
D
```

- Uses bold black uppercase block letters.
- Adds subtle depth/shadow behind the letters to mimic physical plastic cut-out letters.
- Adds faint horizontal guide rails/grooves behind the text rows.
- Keeps editor preview and final display consistent because both use `display.html` and `display-app.js`.
- Bumped active cache-busting links and scripts to `v=28.14`.

## Firebase / Firestore / Storage Impact

No Firebase config changes.

No Firestore rules changes.

No Firestore indexes added or removed.

No Firebase Storage rules or path changes.

No database migration is required. This is a frontend template rendering update only.

## Install / Upload Steps

1. Extract the ZIP package.
2. Upload the extracted files to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

3. Replace existing files.
4. Commit with:

```text
Upload v28.14 classic black white board layout full package
```

5. Wait 1-3 minutes for GitHub Pages to publish.
6. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.14
```

## Manual Test Checklist

1. Open the patron app and sign in.
2. Choose a location and select the Traditional Black & White template.
3. Enter `Happy Birthday D` as the main message.
4. Confirm preview row 1 is `HAPPY`.
5. Confirm preview row 2 is `BIRTHDAY`.
6. Confirm preview row 3 is `D`.
7. Confirm all letters remain inside the white center board.
8. Confirm faint horizontal guide rails/grooves appear behind each row.
9. Confirm letters are bold black uppercase with subtle physical depth/shadow.
10. Submit or preview the final display URL and confirm it matches the editor preview.

## Rollback Plan

Preferred rollback:

1. Revert the GitHub commit that uploaded v28.14.
2. Or upload the previous known-good package, such as v28.13.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.13-rollback-test
```

Helper script:

```powershell
.\rollback-v28-14.ps1 -PreviousPackagePath "C:\path\to\previous-package.zip" -OutputPath "C:\path\to\rollback-upload"
```

The helper script prepares a rollback upload folder from a previous ZIP. It does not push to GitHub or delete live data.

No Firestore or Storage rollback is needed for v28.14.

---

# FLOQR ShoutOut v28.15 Classic Board Preview Alignment Fix

## Package

```text
jadz-shoutout-v28-15-classic-board-preview-alignment-full-package.zip
```

## What Changed

- Fixed the Classic Black & White preview so text no longer floats into the red/black background.
- Moved the three-row text grid lower and tighter inside the white center board.
- Reduced row font sizing for iframe/mobile previews so large words stay inside the board.
- Forced the normal subtitle element to stay hidden for the Classic Black & White template.
- Renders the main and sub message through the same three board rows.
- Example: `DB in da House` plus `Holla @the_don_4ld` now becomes:

```text
DB IN DA
HOUSE
HOLLA
```

- Preserves the birthday-specific split:

```text
HAPPY
BIRTHDAY
D
```

- Bumped active cache-busting links and scripts to `v=28.15`.

## Firebase / Firestore / Storage Impact

No Firebase config changes.

No Firestore rules changes.

No Firestore indexes added or removed.

No Firebase Storage rules or path changes.

No database migration is required. This is a frontend display rendering update only.

## Install / Upload Steps

1. Extract the ZIP package.
2. Upload the extracted files to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

3. Replace existing files.
4. Commit with:

```text
Upload v28.15 classic board preview alignment full package
```

5. Wait 1-3 minutes for GitHub Pages to publish.
6. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.15
```

## Manual Test Checklist

1. Open the patron app and sign in.
2. Choose Traditional Black & White.
3. Enter `DB in da House` as the main message.
4. Enter `Holla @the_don_4ld` as the sub message.
5. Confirm the preview text stays inside the white board.
6. Confirm the sub message does not appear as a separate floating line.
7. Test `Happy Birthday D` and confirm the rows are `HAPPY`, `BIRTHDAY`, and `D`.
8. Confirm final display URL matches the editor preview.

## Rollback Plan

Preferred rollback:

1. Revert the GitHub commit that uploaded v28.15.
2. Or upload the previous known-good package, such as v28.14.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.14-rollback-test
```

Helper script:

```powershell
.\rollback-v28-15.ps1 -PreviousPackagePath "C:\path\to\previous-package.zip" -OutputPath "C:\path\to\rollback-upload"
```

The helper script prepares a rollback upload folder from a previous ZIP. It does not push to GitHub or delete live data.

No Firestore or Storage rollback is needed for v28.15.

---

# FLOQR ShoutOut v28.16 Media Upload Display Pipeline Fix

## Package

```text
jadz-shoutout-v28-16-media-upload-display-pipeline-full-package.zip
```

## What Changed

- Fixed patron media submissions so the visible Photo/Video uploader is awaited before the Firestore ShoutOut document is created.
- Saves these fields on submitted ShoutOut documents when media exists:

```text
mediaUrl
mediaType
mediaFileName
mediaStoragePath
mediaUploadedAt
```

- Admin approval now copies those media fields into `liveContent/{clubLocationId}`.
- Display rendering now uses `mediaType` first:
  - `image` renders an `<img>`.
  - `video` renders `<video autoplay muted loop playsinline>`.
- The `IMAGE / VIDEO` placeholder appears only when no `mediaUrl` exists.
- Admin preview links now include `mediaType`.
- Existing text-only ShoutOuts continue to work.
- Fixed an approval notification bug where approval also created rejected audit/notification entries.
- Bumped active cache-busting links and scripts to `v=28.16`.

## Firebase / Firestore / Storage Impact

No Firebase config changes.

No Firestore rules changes.

No Firestore indexes added or removed.

No Firebase Storage rules or path changes.

No migration is required. New media metadata fields are added only to new submissions with uploaded media.

## Install / Upload Steps

1. Extract the ZIP package.
2. Upload the extracted files to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

3. Replace existing files.
4. Commit with:

```text
Upload v28.16 media upload display pipeline full package
```

5. Wait 1-3 minutes for GitHub Pages to publish.
6. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.16
```

## Manual Test Checklist

1. Submit a ShoutOut with an image.
2. Confirm `shoutouts/{id}` contains `mediaUrl` and `mediaType: image`.
3. Approve it as admin.
4. Confirm `liveContent/{clubLocationId}` contains the same media fields.
5. Open `display.html?location=zebbies-garden-washington-dc&v=28.16`.
6. Confirm the uploaded image appears instead of `IMAGE / VIDEO`.
7. Repeat with an MP4 video.
8. Confirm the video autoplays muted and loops.
9. Submit a text-only media template ShoutOut.
10. Confirm the placeholder appears only when no media was uploaded.

## Rollback Plan

Preferred rollback:

1. Revert the GitHub commit that uploaded v28.16.
2. Or upload the previous known-good package, such as v28.15.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.15-rollback-test
```

Helper script:

```powershell
.\rollback-v28-16.ps1 -PreviousPackagePath "C:\path\to\previous-package.zip" -OutputPath "C:\path\to\rollback-upload"
```

The helper script prepares a rollback upload folder from a previous ZIP. It does not push to GitHub or delete live data.

Database rollback is normally not needed. If a specific media ShoutOut must be removed, delete or update only that `liveContent/{clubLocationId}` document or the related pending `shoutouts/{id}` document manually.

---

# FLOQR ShoutOut v28.24-f Navigation + Messages Fix Package

## Package

```text
shoutoutwepp,vers-28.24-f-full-package.zip
```

## What Changed

- Removed the duplicated generic `âÃ³ÎÃÃ¡â¬Ã Back` button.
- Standardized workflow back buttons as page-specific `âÃ³ÎÃÃ¡â¬Ã Back to ...` controls.
- Added clearer workflow labels such as `Screen 3B âÃ³ÎÃ©Â¼ÎÃÂ¥ Club / Search` and `Screen 4 âÃ³ÎÃ©Â¼ÎÃÂ¥ Club / Select ShoutOut Template`.
- Removed the bottom Messages / Chats / Notifications bar.
- Merged notifications into Messages counts and the Messages tab.
- Consolidated the previous v28.16 media upload/display pipeline fix and the Classic Black & White board size refinement into one `28.24-f` fix release.
- Adopted release suffix convention: `-f` for fixes and `-nf` for new features.
- Enlarged the Classic Black & White white center board.
- Moved the white board upward to reduce excess red/black header space.
- Enlarged and strengthened the three cut-out letter rows.
- Preserved the three-row board behavior and birthday split.
- Preserved the v28.16 media upload/display pipeline fix.
- Bumped active cache-busting links and scripts to `v=28.24-f`.

## Firebase / Firestore / Storage Impact

No Firebase config changes.

No Firestore rules changes.

No Firestore indexes added or removed.

No Firebase Storage rules or path changes.

No database migration is required. This is a frontend display CSS refinement only.

## Install / Upload Steps

1. Extract the ZIP package.
2. Upload the extracted files to the GitHub repo root:

```text
https://github.com/jadzadco/shoutout-demo
```

3. Replace existing files.
4. Commit with:

```text
Upload v28.24-f navigation messages fix package
```

5. Wait 1-3 minutes for GitHub Pages to publish.
6. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.24-f
```

## Manual Test Checklist

1. Open a Classic Black & White display preview.
2. Confirm the white center board is larger than v28.16.
3. Confirm the text is larger and bolder.
4. Confirm text remains fully inside the white board.
5. Confirm the red/black header space above the board is reduced.
6. Confirm image/video templates still render uploaded media.

## Rollback Plan

Preferred rollback:

1. Revert the GitHub commit that uploaded v28.24-f.
2. Or upload the previous known-good package, such as v28.16.
3. Test with:

```text
https://jadzadco.github.io/shoutout-demo/?v=28.16-rollback-test
```

Helper script:

```powershell
.\rollback-v28-24-f.ps1 -PreviousPackagePath "C:\path\to\previous-package.zip" -OutputPath "C:\path\to\rollback-upload"
```

The helper script prepares a rollback upload folder from a previous ZIP. It does not push to GitHub or delete live data.

No Firestore or Storage rollback is needed for v28.24-f.
