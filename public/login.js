function initGoogleSignIn() {
  google.accounts.id.initialize({
    client_id: "733050984795-ipfh4mvct7trh6kr5ej6prrs9ur2kinn.apps.googleusercontent.com",
    callback: handleGoogleCredentialResponse
  });

  const wrapper = document.getElementById("google-btn-wrapper");
  if (!wrapper) {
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
  const invitationToken = urlParams.get('invitation');
  if (invitationToken) {
    sessionStorage.setItem('dexflow-invitation-token', invitationToken);
    window.history.replaceState(null, '', 'login.html');
    const existingToken = localStorage.getItem('andriu-token');
    if (existingToken) {
      showToast('Validando la invitación...', 'info');
      finishAuthentication(existingToken);
    } else {
      showToast('Inicia sesión o crea una cuenta para aceptar la invitación.', 'info');
    }
  }
  if (resetToken) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-reset').classList.add('active');
    document.getElementById('reset-token').value = resetToken;
    window.history.replaceState(null, '', 'login.html');
  }

  // API Call handlers
  document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
      const { token } = await ApiClient.login({ email, password });
      await finishAuthentication(token);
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
      const { token } = await ApiClient.register({ name, email, password });
      await finishAuthentication(token);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-forgot').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('forgot-email').value;
    try {
      const result = await ApiClient.requestPasswordReset(email);
      showToast(result.message, 'success');
      e.target.reset();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-reset').addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = document.getElementById('reset-token').value;
    const newPassword = document.getElementById('reset-password').value;
    try {
      await ApiClient.resetPassword(token, newPassword);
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
    showToast('Error de autenticación con Google', 'error');
    return;
  }
  try {
    const { token } = await ApiClient.googleLogin(response.credential);
    await finishAuthentication(token);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function finishAuthentication(token) {
  localStorage.setItem('andriu-token', token);
  const invitationToken = sessionStorage.getItem('dexflow-invitation-token');
  if (invitationToken) {
    try {
      const result = await ApiClient.acceptInvitation(invitationToken);
      sessionStorage.removeItem('dexflow-invitation-token');
      localStorage.setItem('dex-flow-current-board', String(result.board_id));
    } catch (error) {
      showToast(error.message, 'error');
      return;
    }
  }
  window.location.href = 'index.html';
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = document.createElement('i');
  icon.className = `fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}`;
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(icon, text);
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast-exit');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
