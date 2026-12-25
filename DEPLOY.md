# Free deploy လုပ်နည်း

အစဉ်လိုက်လုပ်ပါ။ Render မှာ card မချိတ်ပါနဲ့။ မချိတ်ထားရင် limit ကျော်တဲ့အခါ ငွေမကောက်ဘဲ service ကိုပဲ ရပ်ပါတယ်။

## 1. GitHub

ဒီ folder ကို GitHub repo အသစ်တစ်ခုထဲ push လုပ်ပါ။ `.env` ဖိုင်တွေ မပါအောင် `.gitignore` မှာ ထည့်ပြီးသားပါ။

## 2. Supabase (database + CV ဖိုင်)

1. Project အသစ်ဖွင့်ပါ။ Region ကို Singapore ရွေးပြီး database password ကို မှတ်ထားပါ။
2. **Storage** မှာ `cvs` ဆိုတဲ့ bucket ဖွင့်ပါ။ **Public bucket ကို ပိတ်ထားပါ။**
3. ဒါတွေကို ကူးယူထားပါ။
   - **Connect → Session pooler** က connection string (port 5432)။ `[YOUR-PASSWORD]` နေရာမှာ password အစားထိုးပါ။ Direct connection က IPv6 ဖြစ်လို့ Render ကနေ မချိတ်နိုင်ပါ။
   - Project URL (`https://xxxx.supabase.co`)
   - **API Keys** ထဲက secret key။ ဒါကို website code ထဲ ဘယ်တော့မှ မထည့်ပါနဲ့။

Password မှာ `@ # / :` လိုစာလုံးပါရင် URL-encode လုပ်ရပါတယ်။ စာလုံးနဲ့ ဂဏန်းပဲသုံးရင် ပိုလွယ်ပါတယ်။

## 3. Render (API)

**New → Web Service** ကနေ repo ကို ရွေးပြီး ဒီအတိုင်းထည့်ပါ။

| Setting | Value |
|---|---|
| Root Directory | `api` |
| Region | Singapore |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Instance Type | Free |

Environment variables:

| Name | Value |
|---|---|
| `NODE_VERSION` | `22.24.0` |
| `DATABASE_URL` | Session pooler string |
| `DATABASE_SSL` | `true` |
| `JWT_SECRET` | `openssl rand -hex 32` ရဲ့ရလဒ် |
| `INVITE_CODE` | ကိုယ်ကြိုက်တဲ့ စကားဝှက်။ သုံးစေချင်သူကိုပဲ ပေးပါ |
| `CORS_ORIGIN` | အခု `http://localhost:4200` ထားပါ၊ အဆင့် 4 ပြီးမှ ပြင်မယ် |
| `STORAGE_DRIVER` | `supabase` |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SECRET_KEY` | secret key |
| `SUPABASE_BUCKET` | `cvs` |

Table တွေကို API စတက်ချိန်မှာ အလိုအလျောက် ဆောက်ပါတယ်။ `https://<name>.onrender.com/health` ဖွင့်လို့ `{"ok":true}` ပေါ်ရင် အောင်မြင်ပါပြီ။

## 4. Cloudflare (website)

1. `web/src/environments/environment.ts` မှာ Render လိပ်စာထည့်ပါ (နောက်ဆုံးမှာ `/` မပါရ)။
2. Terminal မှာ:

   ```bash
   cd web
   npm install
   npm run deploy
   ```

   ပထမဆုံးအကြိမ်မှာ Cloudflare login ဖွင့်ခိုင်းပါမယ်။
3. ရလာတဲ့ `https://jobfile.<you>.workers.dev` ကို Render ရဲ့ `CORS_ORIGIN` မှာ ထည့်ပြီး save လုပ်ပါ။

## 5. စသုံးရန်

- Website ဖွင့်ပြီး invite code နဲ့ account ဖွင့်ပါ။
- Demo account လိုရင် `api/.env.production` ဖိုင်ဆောက်ပြီး အဆင့် 3 က variable တွေထည့်၊ ပြီးရင် `npm run seed:demo:prod`။ Login စာမျက်နှာမှာ "Look around the demo" ခလုတ် ပေါ်လာပါမယ်။

## သိထားရန်

- Render က 15 မိနစ် မသုံးရင် အိပ်ပါတယ်။ ပထမဆုံးဖွင့်ချိန် 1 မိနစ်လောက် ကြာနိုင်ပါတယ်။
- Supabase က တစ်ပတ်လောက် မသုံးရင် project ကို pause လုပ်တတ်ပါတယ်။ Dashboard မှာ **Resume project** နှိပ်ရင် data ပြန်ရပါတယ်။
- လစဉ် **Download CSV** နဲ့ backup ယူပါ။ CSV မှာ CV ဖိုင်တွေ မပါလို့ မူရင်းဖိုင်တွေကို ကိုယ့်စက်မှာ ဆက်သိမ်းထားပါ။
- Password မေ့သွားရင် (email နဲ့ reset လုပ်တာ မပါသေးပါ):
  `npm run reset-password:prod -- someone@example.com "new password"`
