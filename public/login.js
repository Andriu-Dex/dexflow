const API_URL = '/api';

function initGoogleSignIn() {
  console.log('Google Identity Services cargado');
  console.log('Origin:', window.location.origin);

  google.accounts.id.initialize({
    client_id: "733050984795-ipfh4mvct7trh6kr5ej6prrs9ur2kinn.apps.googleusercontent.com",
    callback: handleGoogleCredentialResponse
  });

  const wrapper = document.getElementById("google-btn-wrapper");
  if (!wrapper) {
    console.error('No existe #google-btn-wrapper');
    return;
  }

  google.accounts.id.renderButton(wrapper, {
    theme: "outline",
    size: "large",
    width: 340
  });
}

document.addEventListener('DOMContentLoaded', () => {

  // Tabs
  document.querySelectorAll('.login-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.login-tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  // Forgot Password Link
  document.getElementById('link-forgot').addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-forgot').classList.add('active');
  });

  document.getElementById('btn-back-login').addEventListener('click', () => {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-login').classList.add('active');
  });

  // Check if there is a reset token in the URL
  const urlParams = new URLSearchParams(window.location.search);
  const resetToken = urlParams.get('token');
  if (resetToken) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-reset').classList.add('active');
    document.getElementById('reset-token').value = resetToken;
  }

  // API Call handlers
  document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || data.error || 'Error al iniciar sesión');

      const token = data.data ? data.data.token : data.token;
      localStorage.setItem('andriu-token', token);
      window.location.href = 'index.html';
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    const confirmPassword = document.getElementById('reg-confirm-password').value;

    if (password !== confirmPassword) {
      showToast('Las contraseñas no coinciden', 'error');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || data.error || 'Error al registrarse');

      const token = data.data ? data.data.token : data.token;
      localStorage.setItem('andriu-token', token);
      window.location.href = 'index.html';
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-forgot').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('forgot-email').value;
    try {
      const res = await fetch(`${API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');

      showToast(data.message, 'success');
      // For local testing, log token or show it
      if (data.token) {
        console.log("Token de recuperación (para entorno local):", data.token);
        // Opcional: autollenar para facilidad de pruebas
        setTimeout(() => {
          document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
          document.getElementById('tab-reset').classList.add('active');
          document.getElementById('reset-token').value = data.token;
        }, 2000);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-reset').addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = document.getElementById('reset-token').value;
    const newPassword = document.getElementById('reset-password').value;
    try {
      const res = await fetch(`${API_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');

      showToast('Contraseña actualizada. Ahora puedes iniciar sesión.', 'success');
      setTimeout(() => {
        window.location.href = 'login.html';
      }, 2000);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Toggle Password Visibility
  document.querySelectorAll('.toggle-password').forEach(icon => {
    icon.addEventListener('click', function () {
      const targetId = this.getAttribute('data-target');
      const input = document.getElementById(targetId);

      if (input.type === 'password') {
        input.type = 'text';
        this.classList.remove('fa-eye');
        this.classList.add('fa-eye-slash');
      } else {
        input.type = 'password';
        this.classList.remove('fa-eye-slash');
        this.classList.add('fa-eye');
      }
    });
  });

});

async function handleGoogleCredentialResponse(response) {
  if (!response.credential) {
    console.error('Google response error:', response);
    showToast('Error de autenticación con Google', 'error');
    return;
  }
  try {
    const res = await fetch(`${API_URL}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: response.credential })
    });
    const data = await res.json();
    
    if (!res.ok) {
      let errorMsg = 'Error al iniciar con Google';
      if (typeof data.error === 'string') errorMsg = data.error;
      else if (data.error && data.error.length > 0) errorMsg = data.error[0].message; // Para errores de Zod
      else if (typeof data.message === 'string') errorMsg = data.message;
      else if (data.error?.message) errorMsg = data.error.message;
      throw new Error(errorMsg);
    }

    const token = data.data ? data.data.token : data.token;
    localStorage.setItem('andriu-token', token);
    window.location.href = 'index.html';
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
    <span>${message}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast-exit');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
