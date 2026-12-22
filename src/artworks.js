import titles from './artworks.json' with { type: 'json' };

export const artworks = titles.map((title, id) => ({
  id, title, image: id ? `/art/art${id}.webp` : '/tideline.jpg',
  metadata: id ? `edition-${id}.json` : 'edition.json',
}));

export function gallery() {
  return `<fieldset class="gallery"><legend>Choose an artwork</legend>
    ${artworks.map(({id,title,image}) => `<label title="${title}">
      <input type="radio" name="artwork" aria-label="${title}" value="${id}" ${id ? '' : 'checked'}>
      <img src="${image}" alt="" loading="lazy">
    </label>`).join('')}
  </fieldset>`;
}

export const preview = `<figure class="print"><img src="/tideline.jpg" width="1000" height="800" alt=""><figcaption>Tideline</figcaption></figure>`;

export function showArt(root, id) {
  const {title,image} = artworks[id];
  const figure = root.querySelector('figure');
  if (figure.dataset.art === String(id)) return;
  figure.dataset.art = id;
  figure.querySelector('figcaption').textContent = title;
  const img = figure.querySelector('img');
  if (img) img.src = image;
  else figure.style.setProperty('--art', `url("${image}")`);
}
