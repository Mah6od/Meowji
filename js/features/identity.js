// First-visit welcome, greetings and the name field in Settings. Names are only ever set as text.
import { checkName, loadName, saveName, isNameKey, MAX_NAME } from '../storage/userName.js';

const $ = id => document.getElementById(id);
const ERRORS = { empty: 'Please type a name.', long: `Please use ${MAX_NAME} characters or fewer.` };
let store;
try { store = window.localStorage; } catch { store = null; }
let { name, writable } = loadName(store);

export const currentName = () => name;
// <bdi> keeps Persian and English names from reordering the sentence around them.
export const nameTag = () => Object.assign(document.createElement('bdi'), { textContent: name });

function render() {
  $('heroTitle').replaceChildren(...(name ? ['Welcome back, ', nameTag(), '!'] : ['Welcome to Meowji']));
  $('companionGreeting').hidden = !name;
  $('companionGreeting').replaceChildren(...(name ? ['Meow, ', nameTag(), '! I’m happy to see you.'] : []));
  $('nameInput').value = name;
}
// Returns false only when the input is not a usable name.
function submit(input, message) {
  const result = checkName(input.value);
  input.toggleAttribute('aria-invalid', Boolean(result.error));
  if (result.error) {
    message.className = 'error';
    message.textContent = ERRORS[result.error];
    input.focus();
    return false;
  }
  name = result.name;
  const saved = writable && saveName(store, name);
  render();
  message.className = saved ? 'hint' : 'error';
  message.textContent = saved ? 'Name saved.' : 'This browser can’t save your name, so it lasts until you leave.';
  return true;
}
$('nameForm').onsubmit = event => {
  event.preventDefault();
  submit($('nameInput'), $('nameStatus'));
};
const welcome = $('welcome');
$('welcomeForm').onsubmit = event => {
  event.preventDefault();
  if (submit($('welcomeName'), $('welcomeError'))) {
    // Keeps the "can't save" warning visible after the dialog closes.
    $('nameStatus').textContent = $('welcomeError').textContent;
    $('nameStatus').className = $('welcomeError').className;
    welcome.close();
  }
};
// Another tab may have saved or changed the name.
addEventListener('storage', event => {
  if (!isNameKey(event.key)) return;
  ({ name, writable } = loadName(store));
  render();
  if (name && welcome.open) welcome.close();
});
render();
if (!name && welcome.showModal) welcome.showModal();
