# Firebase setup guide for the owner (TASK-025, TASK-026)

This guide is in Hebrew because the owner follows it herself. It is an exception to
ADR-007; the Firebase console's own labels are quoted in English as they appear.
Terms checked on 2026-12-08 (see "Plan terms" below).

<div dir="rtl">

## מדריך הקמת Firebase

מה צריך: חשבון Google, דפדפן במחשב, וחצי שעה. Claude לא מקליד סיסמאות או פרטי אשראי.
את כל מה שקשור לסיסמה ולתשלום את עושה בעצמך.

### שלב 1: יצירת הפרויקט

1. להיכנס ל-https://console.firebase.google.com עם חשבון ה-Google שלך.
2. ללחוץ "Create a project" (או "Get started").
3. שם הפרויקט: `WasserLaps`. Firebase יציע מזהה פרויקט (Project ID), למשל
   `wasserlaps-1a2b3`. לרשום אותו בצד.
4. Google Analytics: **לכבות** (לא צריך את זה, ועדיף לפרטיות).
5. ללחוץ "Create project" ולחכות שיסתיים.

### שלב 2: רישום האפליקציה (Web app)

1. במסך הפרויקט ללחוץ על הסמל `</>` ("Web").
2. App nickname: `WasserLaps`. **לא** לסמן "Also set up Firebase Hosting" (נעשה את זה
   בשלב ההעלאה לאוויר).
3. ללחוץ "Register app". יופיע קטע קוד עם `firebaseConfig`, ובו השדות
   `apiKey`, `authDomain`, `projectId`, `storageBucket`, `appId`.
4. להעתיק את הקטע הזה ולשלוח לי בצ'אט. הערכים האלה **ציבוריים מטבעם** (הם מופיעים
   בכל אפליקציית Firebase), ומה שמגן על הנתונים הם כללי האבטחה. אני אכניס אותם לקובץ
   `app/.env.local`, שלא נשמר ב-Git.

### שלב 3: כניסה עם אימייל וסיסמה

1. בתפריט: "Build" ← "Authentication" ← "Get started".
2. בלשונית "Sign-in method": לבחור "Email/Password", להפעיל את המתג הראשון
   ("Email/Password") ולשמור. את המתג השני ("Email link") להשאיר כבוי.
3. בלשונית "Settings" ← "User actions": **לבטל** את הסימון "Enable create (sign-up)"
   וגם את "Enable deletion", ולשמור. כך אף אחד אחר לא יוכל לפתוח משתמש (Q2).
4. בלשונית "Users" ← "Add user": האימייל שלך וסיסמה שתבחרי. **לא לשלוח לי את הסיסמה.**

### שלב 4: מסד הנתונים (Firestore)

1. "Build" ← "Firestore Database" ← "Create database".
2. Edition: "Standard" אם נשאלת.
3. Location: `nam5 (United States)`. אי אפשר לשנות מיקום אחר כך. ההמלצה היא ארה"ב
   כדי שיהיה באותו אזור כמו אחסון הקבצים (שלב 5), שהמכסה החינמית שלו קיימת רק שם.
4. לבחור "Start in production mode" (הכול נעול). את הכללים שלנו אני מעלה בשלב 3 של
   הפרויקט (TASK-027).

### שלב 5: אחסון הקבצים הגולמיים — החלטה D-1

**הוחלט ב-13.12.2026 (CR-002): נשארים במסלול החינמי, ומדלגים על השלב הזה.** עותק
לדיבוג של הקבצים הקטנים נשמר במסד הנתונים ל-3 חודשים. מה שכתוב למטה נשאר לתיעוד.

לפי התנאים הנוכחיים של Firebase, **אחסון קבצים (Cloud Storage) דורש את מסלול Blaze**
("pay-as-you-go"), כלומר לחבר כרטיס אשראי לחשבון חיוב של Google Cloud. בפרויקט שנשאר
במסלול החינמי (Spark) אין גישה לאחסון קבצים בכלל.

**אפשרות א: לעבור ל-Blaze, עם התראת תקציב.**
- בכמות שלנו (כ-17MB היום) העלות צפויה להיות 0$: יש מכסה חינמית ("Always Free") של
  Cloud Storage באזורי ארה"ב, וגם מכסות Firestore ו-Authentication נשארות חינמיות.
- התראת תקציב **רק מתריעה ואינה עוצרת חיוב**. הסיכון נמוך כי רק את יכולה להיכנס,
  אבל הוא לא אפס.
- איך: "Usage and billing" (בתחתית התפריט) ← "Modify plan" ← "Blaze" ← ליצור או
  לבחור חשבון חיוב ולהזין את פרטי הכרטיס בעצמך. אחר כך ב-Google Cloud Console:
  "Billing" ← "Budgets & alerts" ← "Create budget", סכום 1$, התראות ב-50%, 90%, 100%.
- אחר כך: "Build" ← "Storage" ← "Get started" ← מיקום `US-CENTRAL1` ←
  "Start in production mode".

**אפשרות ב: להישאר במסלול החינמי, בלי כרטיס.**
- הכול עובד חוץ מגיבוי הקבצים הגולמיים בענן: הם נשארים רק במחשב שלך (בתיקייה
  `watchFiles`). הנתונים המפוענחים (האימונים, הסטים והבריכות) כן נשמרים בענן ונראים
  בטלפון.
- זה שינוי לעומת מה שאושר ב-Q3, אז אני אתעד אותו כבקשת שינוי. אפשר לעבור ל-Blaze
  בכל זמן מאוחר יותר ולהעלות את הקבצים אז.

### שלב 6: מה לשלוח לי

1. את קטע ה-`firebaseConfig` משלב 2.
2. את ההחלטה D-1: א (Blaze עם התראה) או ב (בלי אחסון קבצים).
3. שסיימת ליצור את המשתמש שלך (בלי הסיסמה).

אחרי זה אני מחבר את האפליקציה לפרויקט, מעלה את כללי האבטחה (לא את האפליקציה עצמה)
ובודק שאת נכנסת ושמשתמש אחר נחסם.

</div>

## Plan terms (checked 2026-12-08)

- Cloud Storage for Firebase, including the default bucket, requires the Blaze plan; on
  Spark, storage calls fail with 402/403. No-cost usage remains on Blaze. New default
  buckets are named `PROJECT_ID.firebasestorage.app` and follow Google Cloud Storage
  pricing, with an "Always Free" tier in US-CENTRAL1, US-EAST1 and US-WEST1.
  Source: [Firebase FAQ, default bucket and billing requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024).
- Firestore, Authentication and Hosting keep their no-cost quotas on both plans; our use is
  far below them (ADR-009).
