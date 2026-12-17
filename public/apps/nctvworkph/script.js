document.querySelectorAll('[data-placeholder-form]').forEach((form) => {
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        form.querySelector('.footer__sent').hidden = false;
    });
});

document.querySelectorAll('[data-path]').forEach((card) => {
    const toggle = card.querySelector('[data-path-toggle]');
    toggle.addEventListener('click', () => {
        const isFlipped = card.classList.toggle('is-flipped');
        toggle.querySelector('span').textContent = isFlipped ? 'Back' : 'See the stack';
    });
});
