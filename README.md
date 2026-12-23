# My Wardrobe - setup
1. supabase.com par project banayein. SQL Editor mein `schema.sql` run karein.
2. Google Cloud Console > OAuth client ID (Web). Redirect URI: Supabase > Authentication > Providers > Google wala callback URL.
3. Client ID aur secret usi Google provider mein daal kar enable karein.
4. Authentication > URL Configuration: Site URL `http://localhost:3000`.
5. `config.js` mein URL aur anon key daalein.
6. Folder mein `python -m http.server 3000` chalayein, phir http://localhost:3000 kholein.

Deploy: Vercel par folder upload karein, aur naya URL step 4 mein add karein.

Note: background removal browser mein chalne wala AI model hai (@imgly/background-removal, AGPL license; closed-source/commercial use se pehle license dekhein).
