const control = document.querySelector('.compare-control');
const frame = document.querySelector('.compare');
const slider = control.querySelector('input');
function positionDivider() {
  frame.style.setProperty('--split', slider.value + '%');
}
slider.addEventListener('input', positionDivider);
positionDivider();
control.hidden = false;
