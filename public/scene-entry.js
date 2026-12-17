// Keep the resting composition visible until the browser observes a scene.
const sceneEntries = new IntersectionObserver(entries => {
  for (const entry of entries) {
    entry.target.classList.toggle('scene-entered', entry.isIntersecting);
  }
});
for (const scene of document.querySelectorAll('.world-backdrop,.project-band,.quote-band,.mast,.case-hero')) {
  sceneEntries.observe(scene);
}
