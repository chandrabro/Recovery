# Recovery Follow-up Assistant (असुली फलो-अप सहायक)

An AI voice asks branch managers about each overdue member's recovery status, asks cross-questions based on their answers, and saves everything for the IT & Recovery unit.

**Free:** Microsoft Nepali voice in Edge + browser speech recognition + free Supabase database + free Vercel hosting. **No Gemini or ChatGPT API.**

---

## What it does

**Branch manager page** (`manager.html`)
- Shows the overdue members of their branch: pending ones and ones already asked.
- Press **▶ सुरु**. The AI reads each question aloud in Nepali, and the manager answers by speaking (🎤) or typing.
- Cross-questions follow automatically. For example, "छोरा विदेशमा छ" leads to "परिवारमा अहिले किस्ता कसले तिर्छ?"
- Unclear answers are asked again. For example, a date answer with no date leads to "ठ्याक्कै कुन मिति?"
- Questions also use member data: a partial promise, a broken earlier promise, or more than 90 days overdue.
- At the end, the manager checks the summary, fixes anything wrong and saves.

**Admin panel** (`admin.html`)
- **Dashboard:** branch-wise follow-up %, members not contacted, promised amount, and reasons for non-payment.
- **Responses:** filter by branch, date and reason, open the full conversation, and **export to Excel**.
- **Members:** upload the overdue list from CBS (Excel/CSV). Monthly "replace" or "add/update" modes are available.
- **Questions:** edit, add, reorder or turn off the main questions.
- **Cross-questions:** your own rules (keywords in Nepali and English, yes/no, amount and date checks).
- **Branches**, **Users** (give each manager a role and branch) and **Settings** (follow-up cycle: weekly or monthly).

---

## Step 1: Try the demo (2 minutes)

Upload this folder to GitHub and deploy it on Vercel (see Step 3) without changing anything. The site opens in **DEMO MODE** with 12 sample members, and data is saved only in that browser. Use it to test the voice in **Microsoft Edge**.

To test on your own computer instead, run `npx serve .` in this folder and open the address it shows. Opening the file by double-clicking won't work, because the browser blocks the scripts and the microphone.

## Step 2: Free database (Supabase)

1. Go to https://supabase.com, sign up for free and create a **New project**. Choose the Mumbai or Singapore region because it's closest to Nepal.
2. Open **SQL Editor → New query**, paste the whole of `supabase/schema.sql` and press **Run**.
3. Go to **Authentication → Sign In / Providers → Email** and turn **OFF "Confirm email"**. That way, managers can log in straight after signing up.
4. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key.
5. Open `js/config.js` and paste them:
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJhbGciOi...',
   ```
   The anon key is safe to put on the website, because database security rules protect the data. **Never** put the `service_role` key here.

## Step 3: Put it online (GitHub + Vercel)

1. Create a new repository on GitHub, for example `recovery-assistant`. Then use **Add file → Upload files** and drag in everything from this folder.
2. Go to https://vercel.com, log in with GitHub and choose **Add New → Project**. Select the repository and press **Deploy**. You don't need any build settings, because it's a plain website.
3. You get a link like `https://recovery-assistant.vercel.app`. It uses https, so the microphone works.
4. Whenever you change a file on GitHub, Vercel updates the site automatically.

## Step 4: First login and adding managers

1. Open the site, choose **Create account** and sign up yourself **first**. The first account automatically becomes **admin**.
2. In the admin panel, open **Members**. Upload the overdue list (use **⬇ Template** to see the columns), and branches are created automatically.
3. Each branch manager opens the site, chooses **Create account** and signs up. Their account stays **pending**.
4. In **Admin → Users**, edit each manager, set **Role = Branch manager** and choose their **branch**. They can then log in and start.

---

## Voice tips

- Use **Microsoft Edge**. In ⚙ Voice, choose **Microsoft Hemkala Online (Natural) – Nepali** or **Sagar**.
- The browser asks for microphone permission the first time. Press **Allow**.
- Speech recognition sends audio to the browser maker's own speech service (Microsoft for Edge, Google for Chrome). It's free but needs internet. If Nepali recognition is weak in Edge, try **Chrome**, or just type. The questions still work.
- Speak names and amounts clearly. The manager can always correct the text before pressing **पठाउनुहोस्** and in the final summary.
- Amounts like "पाँच हजार", "५ हजार ५ सय", "12,500" or "पुरै" are understood. Dates like "भोलि", "अर्को हप्ता", "दुई हप्तामा", "१५ दिनमा" or "पुस १५" are understood too.

## Writing cross-question rules (Admin → Cross-questions)

| When | Example |
|---|---|
| Answer contains keyword | after `reason`, keywords `विदेश, abroad, malaysia` → ask "परिवारमा अहिले किस्ता कसले तिर्छ?" and set the category to Abroad |
| Answer is NO | after `contacted` → "किन सम्पर्क हुन सकेन?" |
| Promised amount less than overdue | after `promise_amount` → "बाँकी रुपैयाँ {remaining} कहिलेसम्म?" |
| Member broke earlier promise | after `promise_amount` → "पहिले {last_promise_date} सम्ममा ... किन पूरा भएन?" |
| Overdue days more than value | after `next_action`, value 90 → "जमानीलाई पत्र वा कानुनी प्रक्रिया सुरु भयो?" |

You can use `{name} {code} {overdue} {days} {loan} {center} {promise_amount} {remaining} {last_promise_date} {last_promise_amount}` inside any question.

## Free-tier limits (enough for one MFI)

- **Supabase free:** 500 MB database, roughly a few hundred thousand responses. A project is **paused after 7 days with no use**. Opening the site regularly prevents this, and if it does pause, press "Restore" in Supabase.
- **Vercel Hobby:** free for this kind of static site.

## Files

```
index.html          login
manager.html        branch manager voice interview
admin.html          admin panel
js/config.js        ← put your Supabase URL + anon key here
js/rules.js         cross-question engine (Nepali/English parsing)
js/seed.js          default questions, rules, demo data
js/db.js            database (Supabase or demo)
js/voice.js         Edge voice + speech recognition
supabase/schema.sql database tables, security rules, default questions
sample-data/        sample overdue member file
```
