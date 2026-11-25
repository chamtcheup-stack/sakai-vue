// Ce qui manque à jsdom, le navigateur simulé des tests, et que PrimeVue ou vue-router appellent
window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
window.scrollTo = () => {};
