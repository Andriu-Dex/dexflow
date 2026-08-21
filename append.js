const fs = require('fs');
const css = `
/* ===== LIGHT MODE VARIABLES ===== */
body.light-mode {
  --bg-primary: #f0f2f5;
  --bg-secondary: #ffffff;
  --bg-card: #ffffff;
  --bg-hover: #f5f6f8;
  --bg-elevated: #ffffff;
  --border-color: #e6e9ef;
  --border-light: #f0f2f5;

  --text-primary: #1f2244;
  --text-secondary: #555878;
  --text-muted: #8b8e9a;
  --text-placeholder: #a5a8b8;

  --shadow-sm: 0 2px 4px rgba(0,0,0,0.05);
  --shadow-md: 0 4px 8px rgba(0,0,0,0.08);
  --shadow-lg: 0 8px 16px rgba(0,0,0,0.1);
  --shadow-glow: 0 0 15px rgba(0, 115, 234, 0.2);
}
`;
fs.appendFileSync('styles.css', css);
fs.appendFileSync('login.css', css);
