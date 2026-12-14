const form = document.querySelector('#project-brief');
form.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(form);
  const body = [
    ['Build', fields.get('build')],
    ['Launch window', fields.get('launch')],
    ['Snack’s scope', fields.get('scope')]
  ].filter(([, value]) => value.trim()).map(([label, value]) => label + ': ' + value.trim()).join('\n\n');
  location.href = 'mailto:hi@zachshallbetter.com?subject=Snack%20Studio%20project&body=' + encodeURIComponent(body);
});
form.hidden = false;
