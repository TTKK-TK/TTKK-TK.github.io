const print = document.querySelector('.brief-actions button');
print.hidden = false;
print.addEventListener('click', () => window.print());
