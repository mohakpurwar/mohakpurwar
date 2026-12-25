# Dashboard

A live portfolio dashboard built with [Astryx](https://github.com/meta/astryx) (Meta's React design system), React 19 and Vite.
Its GitHub numbers come from `stats.json`, which the profile workflow rebuilds daily on the `output` branch.

```sh
cd dashboard
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs dist/
```

Deploy on Vercel: New Project → import `mohakpurwar/mohakpurwar` → Root Directory `dashboard` → Deploy.
Edit your profile, experience, stack and projects at the top of `src/App.jsx`.
