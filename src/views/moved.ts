import { NEW_ADDRESS, atOldAddress } from '../moved';
import { isNative, onIos } from '../native';
import { anyPhoto } from '../photos';

/** What the button that saves a backup says: a phone hands the file to its share sheet, a browser downloads it. */
export const saveWord = () => (isNative() || onIos() ? 'Save backup' : 'Download backup');

/** Under the website's old address, for who has a log there: where the website is now, and how to bring everything along. */
export const movedCard = () =>
  atOldAddress()
    ? `<div class="card moved"><h2>This website has a new address</h2><p class="note">It is <b>${NEW_ADDRESS.replace(/^https:\/\/|\/$/g, '')}</b>. A browser keeps what you logged for each address apart, so bring it along once:</p>
  <ol class="cues"><li>Tap ${saveWord()} here.</li><li>Open the new address and tap Restore a backup.</li></ol>${anyPhoto() ? '<p class="note">The photos of your meals aren’t in the backup. They stay here.</p>' : ''}
  <div class="row"><button class="ghost" data-act="export">${saveWord()}</button><a class="btn" href="${NEW_ADDRESS}">Open the new address</a></div></div>`
    : '';
