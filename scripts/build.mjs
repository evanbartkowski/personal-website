import { mkdir, copyFile, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { skillGroups, projects } from '../content.js';
import { pages, applyMetadata, renderHead, readSearchConfig, exportDiscovery } from './site-seo.mjs';
import { exportBlog } from './export-blog.mjs';
import { versionBuiltAssets } from './version-assets.mjs';
import { portraitFallback } from './portrait-fallback.mjs';
import { createHash } from 'node:crypto';
import { featured } from '../server/public-code.mjs';
const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist');
// Start with a fresh export so removed assets cannot linger on the site.
if (relative(root, output) !== 'dist') throw new Error('Build output must stay inside the project dist directory');
const config = JSON.parse(await readFile(resolve(root, 'firebase.json'), 'utf8'));
if (config.hosting?.site !== 'personal-website-7d04c' || config.hosting?.public !== 'dist') throw new Error('Invalid Firebase hosting target');
await rm(output, {recursive: true, force: true});
await mkdir(resolve(root, 'dist/vendor'), {recursive: true});
for (const file of ['exploration.js', 'exploration.css', 'universe.css', 'secrets.js', 'secrets.css', 'lost-sector.js', 'atlas.js', 'skills-tree.js', 'phenomena.js', 'cosmos-gl.js', 'celestial-bodies.js', 'discovery.js', 'index.html', 'experience.html', 'credentials.html', 'projects.html', 'about.html', 'style.css', 'background.css', 'credentials.css', 'cyber.css', 'celestial.css', 'interactions.css', 'polish.css', 'settings.css', 'theme.css', 'navigation-layout.css', 'home-polish.css', 'footer.css', 'portfolio.css', 'panel-glow.css', 'palette-depth.css', 'visitor-map.css', 'visitor-map.js', 'visitor-tracking.js', 'terminal-experience.css', 'terminal-visuals.js', 'terminal-game.js', 'arcade-model.js', 'terminal-help.js', 'cyber-challenge-model.js', 'cyber-challenge.js', 'cyber-challenge.css', 'settings.js', 'music-player.js', 'navigation.js', 'page-lifecycle.js', 'app.js', 'reactor.js', 'dyson-fallback.js', 'ambient.js', 'lunar-surface.js', 'portrait.js', 'portrait-geometry.js', 'portrait-chat.js', 'portrait-chat.css', 'virtual-shell.js', 'content.js', 'credential-data.js', 'credential-archive.js', 'favicon.svg', 'favicon.ico', 'site.webmanifest', 'blog.html', 'blog.js', 'blog.css', 'study-guide.js', 'study-guide-reader.js', 'study-guide.css']) {
  await copyFile(resolve(root, file), resolve(root, 'dist', file));
}
// Keep the public skills lists and terminal/AI facts on the same source data.
const escapeHTML = value => String(value).replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]));
const skillsMarkup = skillGroups.map(group => `<article class="skill-domain toolkit-item reveal"><div class="skill-domain-head"><h3>${escapeHTML(group.title)}</h3></div><p class="skill-domain-context">${escapeHTML(group.context)}</p><ul class="skill-list">${group.items.map(item => `<li>${escapeHTML(item)}</li>`).join('')}</ul><div class="skill-evidence"><span>APPLIED IN</span><a href="${escapeHTML(group.sourceHref)}"${group.sourceHref.startsWith('https:') || group.sourceHref.endsWith('.pdf') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${escapeHTML(group.sourceLabel)} <span aria-hidden="true">↗</span></a></div></article>`).join('\n');
const experienceSource = await readFile(resolve(root, 'experience.html'), 'utf8');
if (!experienceSource.includes('<!-- skills:start -->') || !experienceSource.includes('<!-- skills:end -->')) throw new Error('Experience skills template is missing');
const experienceExport = experienceSource.replace(/<!-- skills:start -->[\s\S]*?<!-- skills:end -->/, `<!-- skills:start -->\n${skillsMarkup}\n<!-- skills:end -->`);
await writeFile(resolve(output, 'experience.html'), experienceExport);
// Static readers receive published entries only; private drafts stay on the server.
const records = JSON.parse(await readFile(resolve(root, 'data/blog-posts.json'), 'utf8'));
const publishedPosts = (Array.isArray(records) ? records : records.posts || []).filter(post => post.status === 'published');
await writeFile(resolve(root, 'dist/blog-data.js'), `export const publishedPosts = ${JSON.stringify(publishedPosts, null, 2)};\n`);
const verification = await readSearchConfig(root);
// Export content and links as HTML so visitors and crawlers can read it without JS.
const wipTapeMarkup = '<span class="wip-tape wip-tape-a" aria-hidden="true"><span>WORK IN PROGRESS &middot; WORK IN PROGRESS &middot; WORK IN PROGRESS &middot; WORK IN PROGRESS</span></span><span class="wip-tape wip-tape-b" aria-hidden="true"><span>WORK IN PROGRESS &middot; WORK IN PROGRESS &middot; WORK IN PROGRESS &middot; WORK IN PROGRESS</span></span>';
const projectMarkup = projects.map(project => `<article class="project-card reveal" data-category="${escapeHTML(project.group)}"${project.wip ? ' data-wip="true"' : ''} id="${escapeHTML(project.id)}" data-project-theme="${escapeHTML(project.id)}"><button class="project-art-button${project.imageType === 'screenshot' ? ' project-screenshot' : ''}" data-project="${escapeHTML(project.id)}" aria-label="Read the ${escapeHTML(project.title)} project dossier"><img src="${escapeHTML(project.artwork)}" alt="${escapeHTML(project.imageAlt || project.title)}" width="${project.imageWidth || 1000}" height="${project.imageHeight || 650}" loading="lazy" />${project.wip ? wipTapeMarkup : ''}<span class="project-art-meta" aria-hidden="true"><span>PROJECT ${escapeHTML(project.number)}</span>${project.wip ? '<span class="project-wip-pill">WORK IN PROGRESS</span>' : ''}</span><span class="project-open" aria-hidden="true">&#8599;</span></button><div class="project-content"><div class="project-title-row"><h3><button data-project="${escapeHTML(project.id)}">${escapeHTML(project.title)}</button></h3><span class="project-category">${escapeHTML(project.category)}</span></div><p>${escapeHTML(project.description)}</p><div class="project-tags">${project.tags.map(tag=>`<span>${escapeHTML(tag)}</span>`).join('')}</div>${project.url ? `<a href="${escapeHTML(project.url)}" class="text-link" target="_blank" rel="noopener noreferrer">${escapeHTML(project.linkLabel)} <span aria-hidden="true">&#8599;</span></a>` : ''}</div></article>`).join('\n');
const snapshot = JSON.parse(await readFile(resolve(root,'data/github-public.json'),'utf8'));
const repositoryMarkup = featured.map(([repo,title,language,description])=>
  `<a data-repository="${repo}" href="https://github.com/evanbartkowski/${repo}" target="_blank" rel="noopener noreferrer"><strong>${escapeHTML(title)} ↗</strong><small>${escapeHTML(language)}</small><p>${escapeHTML(description)}</p><time></time></a>`
).join('\n') + '<script type="application/json" data-snapshot>'+JSON.stringify(snapshot).replaceAll('<','\\u003c')+'</script>';
const projectSource = (await readFile(resolve(output,'projects.html'),'utf8')).replace('<!-- repositories -->',repositoryMarkup);
if (!projectSource.includes('<!-- projects:start -->')) throw new Error('Missing static project template');
await writeFile(resolve(output,'projects.html'),projectSource.replace(/<!-- projects:start -->[\s\S]*?<!-- projects:end -->/,`<!-- projects:start -->\n${projectMarkup}\n<!-- projects:end -->`));
const {articlePaths, postsMarkup} = await exportBlog({root, output, posts:publishedPosts, renderHead:page=>renderHead(page,verification)});
const featuredBlogCard = '<article class="blog-card"><div class="blog-card-body"><h2><a href="/blog/microsoft-information-security-administrator.html">How to Pass SC-401 (Microsoft Certified: Information Security Administrator Associate) in One Day</a></h2><p>Practical SC-401 overview, Microsoft Purview study guide, and 100 original practice questions.</p></div><div class="blog-card-side"><span class="blog-card-meta-line"><time datetime="2026-12-21">Dec 21, 2026</time> · 100 questions</span><a class="blog-card-arrow" href="/blog/microsoft-information-security-administrator.html" aria-label="Read How to Pass SC-401 in One Day"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 19 5M9 5h10v10"/></svg></a></div></article>';
const totalBlogEntries = 1 + publishedPosts.length;
let blogSource = await readFile(resolve(output,'blog.html'),'utf8');
blogSource = blogSource.replace(/<!-- blog:posts:start -->[\s\S]*?<!-- blog:posts:end -->/,`<!-- blog:posts:start -->${featuredBlogCard}${postsMarkup ? `\n${postsMarkup}` : ''}<!-- blog:posts:end -->`);
blogSource = blogSource.replace(/(<span id="post-count">)[\s\S]*?(<\/span>)/,`$1${String(totalBlogEntries).padStart(2,'0')} ${totalBlogEntries === 1 ? 'ENTRY' : 'ENTRIES'}$2`);
await writeFile(resolve(output,'blog.html'),blogSource);

await mkdir(resolve(output, 'blog'), {recursive: true});
await mkdir(resolve(output, 'data'), {recursive: true});
await copyFile(resolve(root, 'data/sc401-questions.json'), resolve(output, 'data/sc401-questions.json'));
await copyFile(resolve(root, 'data/sc401-study-guide.json'), resolve(output, 'data/sc401-study-guide.json'));
const studyGuidePage = {
  file: 'blog/microsoft-information-security-administrator.html',
  path: '/blog/microsoft-information-security-administrator.html',
  title: 'How to Pass SC-401 (Microsoft Certified: Information Security Administrator Associate) in One Day | Evan Bartkowski',
  description: 'Practical SC-401 overview, Microsoft Purview study guide, and 100 original practice questions to pass Microsoft Certified: Information Security Administrator Associate.',
};
const studyHtml = await readFile(resolve(root, studyGuidePage.file), 'utf8');
await writeFile(resolve(output, studyGuidePage.file), applyMetadata(studyHtml, studyGuidePage, verification));
for (const page of pages) {
  const html = await readFile(resolve(output,page.file),'utf8');
  await writeFile(resolve(output,page.file),applyMetadata(html,page,verification));
}
// Reuse the portfolio header and dialogs for the blog, study guide and published articles.
const blogHeader = projectSource.match(/<header class="site-header">[\s\S]*?<nav id="mobile-nav"[^>]*>.*?<\/nav>/)[0]
  .replaceAll(' aria-current="page"', '').replaceAll('href="/blog.html"', 'href="/blog.html" aria-current="page"');
const tools = projectSource.match(/<div id="toast"[\s\S]*?(?=<noscript>)/)[0];
for (const file of ['blog.html', studyGuidePage.file, ...articlePaths.map(path => path.slice(1))]) {
  const html = await readFile(resolve(output, file), 'utf8');
  await writeFile(resolve(output, file), html.replace('<!-- shared:header -->', () => blogHeader)
    .replace('<!-- shared:tools -->', () => tools));
}
const extraPages = ['404.html', 'observatory.html', 'echo.html'];
for (const file of extraPages) {
  const page = (await readFile(resolve(root,file),'utf8'))
  .replace('<!-- shared:styles -->',projectSource.match(/<link [^>]+href="\/[^"]+\.css"[^>]*>/g).join('\n'))
  .replace('<!-- shared:header -->',()=>blogHeader.replaceAll(' aria-current="page"',''))
  .replace('<!-- shared:tools -->',()=>tools);
  await writeFile(resolve(output,file),page);
}
for (const file of [...pages.map(p=>p.file),studyGuidePage.file,...extraPages,...articlePaths.map(p=>p.slice(1))]) {
  const path = resolve(output, file);
  const html = await readFile(path, 'utf8');
  await writeFile(path,html.replace('</head>', '  <link rel="stylesheet" href="/universe.css" />\n  <link rel="stylesheet" href="/exploration.css" />\n  <link rel="stylesheet" href="/secrets.css" />\n</head>'));
}
await exportDiscovery({output,articlePaths:[studyGuidePage.path, ...articlePaths],verification});
// Chat status comes from the server-side function; no credentials or simulated
// API responses belong in the static export.
// Keep unused social-preview sources out of the public sky assets.
await cp(resolve(root, 'assets'), resolve(root, 'dist/assets'), {
  recursive: true,
  filter: path => !/^(?:sky\/(?:orbit|veil|drifter)\.webp|artwork\/credential-atlas\.webp)$/.test(relative(resolve(root,'assets'),path).replaceAll('\\','/'))
});
const portraitData = JSON.parse(await readFile(resolve(root, 'assets/portrait/evan-face.json'), 'utf8'));
let homeStyles = await readFile(resolve(output, 'home-polish.css'), 'utf8');
for (const [name, svg] of [['evan-projection.svg', portraitFallback(portraitData)], ['evan-projection-eyes.svg', portraitFallback(portraitData, {eyesOnly: true})]]) {
  await writeFile(resolve(output, 'assets/portrait', name), svg);
  const revision = createHash('sha256').update(svg).digest('hex').slice(0, 12);
  homeStyles = homeStyles.replaceAll(`/assets/portrait/${name}`, `/assets/portrait/${name}?v=${revision}`);
}
await writeFile(resolve(output, 'home-polish.css'), homeStyles);
const threeModuleMin = await readFile(resolve(root, 'node_modules/three/build/three.module.min.js'), 'utf8');
await writeFile(resolve(root, 'dist/vendor/three.module.js'), threeModuleMin.replaceAll('./three.core.min.js', './three.core.js'));
await copyFile(resolve(root, 'node_modules/three/build/three.core.min.js'), resolve(root, 'dist/vendor/three.core.js'));
const {version} = await versionBuiltAssets({root, output});
console.log(`Built personal vault to dist/ with local assets and Three.js (version ${version}).`);
