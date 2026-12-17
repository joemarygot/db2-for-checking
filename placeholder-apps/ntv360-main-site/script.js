const cards = [...document.querySelectorAll('.solution')];
const tabs = [...document.querySelectorAll('.demo__tab')];
const demoImage = document.querySelector('[data-demo-image]');
const demoLabel = document.querySelector('[data-demo-label]');
const codes = ['FND', 'LDG', 'BRD', 'SCR'];

function selectSolution(index) {
    cards.forEach((card, i) => card.classList.toggle('is-active', i === index));
    tabs.forEach((tab, i) => tab.classList.toggle('is-active', i === index));
    demoImage.src = cards[index].dataset.image;
    demoLabel.textContent = `0${index + 1} / ${codes[index]}`;
}

tabs.forEach((tab, i) => tab.addEventListener('click', () => selectSolution(i)));
cards.forEach((card, i) => card.addEventListener('mouseenter', () => selectSolution(i)));
