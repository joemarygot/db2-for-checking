document.querySelectorAll('[data-placeholder-form]').forEach((form) => {
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        form.querySelector('.lead-form__sent').hidden = false;
    });
});
