// Aplica o tema salvo antes da pintura para evitar o "piscar" do tema claro.
// Fica num arquivo (e não inline no index.html) para a CSP não precisar de 'unsafe-inline'.
try {
  var t = localStorage.getItem('chessforall-theme');
  if (t !== 'light' && t !== 'dark') {
    t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = t;
} catch {
  // Sem localStorage: fica o tema padrão do CSS.
}
