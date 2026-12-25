import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { profile, projects } from '../content.js';
import { credentialDocuments } from '../credential-data.js';

export const siteOrigin = 'https://evanbartkowski.com';
export const pages = [
  {file: 'index.html', path: '/', title: 'Evan Bartkowski | Cybersecurity & Software Engineering', description: 'Explore Evan Bartkowski’s cybersecurity engineering at CyberMaxx, software projects, AI and machine learning research, game development, and certifications.'},
  {file: 'about.html', path: '/about.html', title: 'About Evan Bartkowski | Cybersecurity & Software', description: 'Meet Evan Bartkowski, a University of Maryland, Baltimore County computer science graduate studying cybersecurity at the Georgia Institute of Technology.'},
  {file: 'experience.html', path: '/experience.html', title: 'Cybersecurity Experience & Technical Skills | Evan Bartkowski', description: 'Evan Bartkowski’s CyberMaxx security work, certifications, skills, and education at the University of Maryland, Baltimore County and Georgia Institute of Technology.'},
  {file: 'credentials.html', path: '/credentials.html', title: 'Certifications | Evan Bartkowski', description: 'View Evan Bartkowski’s original certification and learning documents, including Microsoft Certified Information Security Administrator Associate, CompTIA Security+, Google Cloud Architect, and academic honors.'},
  {file: 'projects.html', path: '/projects.html', title: 'Software Engineering, AI & Game Projects | Evan Bartkowski', description: 'Explore Evan Bartkowski’s browser games, Python software, Linux systems work, social bot detection research, and public GitHub repositories.'},
  {file: 'blog.html', path: '/blog.html', title: 'Cybersecurity & Engineering Blog | Evan Bartkowski', description: 'Notes from Evan Bartkowski on cybersecurity, Linux systems, software engineering, machine learning, and building original applications and games.'},
];
export const escapeHTML = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
const absolute = path => new URL(path, siteOrigin).href;
const personId = `${siteOrigin}/#evan-bartkowski`;
const siteId = `${siteOrigin}/#website`;
const logoId = `${siteOrigin}/#logo`;

export function previewFor(path) {
  if(path==='/projects.html')return '/assets/social-projects.png';
  if(['/experience.html','/credentials.html'].includes(path))return '/assets/social-experience.png';
  if(path.startsWith('/blog'))return '/assets/social-blog.png';
  return '/assets/social-preview.png';
}

export function structuredData({title, description, path, article}) {
  const url = absolute(path);
  const graph = [
    {'@type':'Person', '@id':personId, name:profile.name, url:`${siteOrigin}/`, jobTitle:profile.role, worksFor:{'@type':'Organization',name:profile.company}, sameAs:[profile.github,profile.linkedin], alumniOf:{'@type':'CollegeOrUniversity',name:'University of Maryland, Baltimore County'}, knowsAbout:['Cybersecurity', 'SIEM implementation', 'Endpoint detection and response', 'Network defense', 'Linux systems programming', 'Python', 'C', 'Software engineering', 'Artificial intelligence', 'Machine learning', 'Game development', 'Cloud computing', 'Three.js'], hasCredential:[{'@type':'EducationalOccupationalCredential','name':'Microsoft Certified: Information Security Administrator Associate','credentialCategory':'certification','recognizedBy':{'@type':'Organization','name':'Microsoft'},'url':'https://learn.microsoft.com/api/credentials/share/en-us/evanbartkowski-7881/BCDDDA1038657C18?sharingId=F5D96E13F7DAC399'},{'@type':'EducationalOccupationalCredential','name':'CompTIA Security+','credentialCategory':'certification','recognizedBy':{'@type':'Organization','name':'CompTIA'}},{'@type':'EducationalOccupationalCredential','name':'CompTIA CySA+','credentialCategory':'certification','recognizedBy':{'@type':'Organization','name':'CompTIA'}},{'@type':'EducationalOccupationalCredential','name':'Google Cloud Certified Professional Cloud Architect','credentialCategory':'certification','recognizedBy':{'@type':'Organization','name':'Google Cloud'}},{'@type':'EducationalOccupationalCredential','name':'CompTIA Security Analytics Professional (CSAP)','credentialCategory':'certification','recognizedBy':{'@type':'Organization','name':'CompTIA'}},{'@type':'EducationalOccupationalCredential','name':'CompTIA Network+','credentialCategory':'certification','recognizedBy':{'@type':'Organization','name':'CompTIA'}}]},
    {'@type':'ImageObject', '@id':logoId, url:absolute('/assets/brand/logo-512.png'), contentUrl:absolute('/assets/brand/logo-512.png'), name:'Evan Bartkowski website silver and blue stars and space logo', width:512, height:512},
    {'@type':'WebSite', '@id':siteId, url:`${siteOrigin}/`, name:profile.name, alternateName:'Evan Bartkowski Portfolio', description:pages[0].description, publisher:{'@id':personId}, image:{'@id':logoId}, inLanguage:'en-US'},
  ];
  const page = {'@type':path === '/about.html' ? 'ProfilePage' : ['/projects.html','/credentials.html','/blog.html'].includes(path) ? 'CollectionPage' : 'WebPage', '@id':`${url}#webpage`, url, name:title, description, isPartOf:{'@id':siteId}, about:{'@id':personId}, primaryImageOfPage:{'@type':'ImageObject',url:absolute(previewFor(path)),width:1200,height:630}, inLanguage:'en-US'};
  if (path === '/' || path === '/about.html') page.mainEntity = {'@id':personId};
  if (path !== '/') {
    const label = article ? article.title : pages.find(item => item.path === path)?.title.split(' | ')[0] || title;
    const items = [{name:'Home',item:`${siteOrigin}/`}, ...(article ? [{name:'Blog',item:absolute('/blog.html')}] : []), {name:label,item:url}];
    const breadcrumb = {'@type':'BreadcrumbList','@id':`${url}#breadcrumb`,itemListElement:items.map((item,index)=>({'@type':'ListItem',position:index+1,...item}))};
    page.breadcrumb = {'@id':breadcrumb['@id']}; graph.push(breadcrumb);
  }
  if (path === '/projects.html') {
    page.mainEntity = {'@type':'ItemList',itemListElement:projects.map((project,index)=>({'@type':'ListItem',position:index+1,item:{'@type':'CreativeWork',name:project.title,description:project.description,image:absolute(project.artwork),creator:{'@id':personId},...(project.url ? {url:project.url} : {})}}))};
  }
  if (path === '/credentials.html') {
    page.mainEntity = {'@type':'ItemList',itemListElement:credentialDocuments.map((record,index)=>({'@type':'ListItem',position:index+1,item:{'@type':'CreativeWork',name:record.title,description:record.detail,genre:record.categoryLabel,url:absolute(record.pdf),creator:{'@type':'Organization',name:record.issuer}}}))};
  }
  if (article) {
    const entry = {'@type':'BlogPosting','@id':`${url}#article`,headline:article.title,description,url,mainEntityOfPage:{'@id':page['@id']},author:{'@id':personId},publisher:{'@id':personId},image:absolute(previewFor(path)),inLanguage:'en-US',articleSection:article.category};
    for (const [key,value] of Object.entries({datePublished:article.publishedAt || article.createdAt,dateModified:article.updatedAt || article.publishedAt || article.createdAt})) if (value && Number.isFinite(Date.parse(value))) entry[key]=new Date(value).toISOString();
    graph.push(entry); page.mainEntity={'@id':entry['@id']};
  }
  graph.push(page);
  return {'@context':'https://schema.org','@graph':graph};
}

export function renderHead(page, verification = {}) {
  const {title,description,path,article} = page;
  const image = absolute(previewFor(path));
  const imageAlt = title.includes(profile.name) ? title : title + ' · ' + profile.name;
  const meta = (attribute, name, value) => `  <meta ${attribute}="${name}" content="${escapeHTML(value)}" />`;
  return [
    `  <title>${escapeHTML(title)}</title>`,
    meta('name','description',description),
    meta('name','author',profile.name),
    meta('name','application-name',profile.name),
    meta('name','robots','index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'),
    meta('property','og:site_name',profile.name),
    meta('property','og:locale','en_US'),
    meta('property','og:title',title),
    meta('property','og:description',description),
    meta('property','og:type',article ? 'article' : 'website'),
    meta('property','og:url',absolute(path)),
    meta('property','og:image',image),
    meta('property','og:image:type','image/png'),
    meta('property','og:image:width','1200'),
    meta('property','og:image:height','630'),
    meta('property','og:image:alt',imageAlt),
    meta('name','twitter:card','summary_large_image'),
    meta('name','twitter:title',title),
    meta('name','twitter:description',description),
    meta('name','twitter:image',image),
    meta('name','twitter:image:alt',imageAlt),
    ...(verification.googleSiteVerification ? [meta('name','google-site-verification',verification.googleSiteVerification)] : []),
    ...(verification.bingSiteVerification ? [meta('name','msvalidate.01',verification.bingSiteVerification)] : []),
    `  <link rel="canonical" href="${escapeHTML(absolute(path))}" />`,
    '  <link rel="icon" href="/assets/brand/favicon-96.png" type="image/png" sizes="96x96" />',
    '  <link rel="icon" href="/assets/brand/favicon-48.png" type="image/png" sizes="48x48" />',
    '  <link rel="icon" href="/assets/brand/favicon-32.png" type="image/png" sizes="32x32" />',
    '  <link rel="shortcut icon" href="/favicon.ico" />',
    '  <link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any" />',
    '  <link rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png" sizes="180x180" />',
    '  <link rel="manifest" href="/site.webmanifest" />',
    '  <link rel="sitemap" href="/sitemap.xml" type="application/xml" />',
    `  <script type="application/ld+json">${JSON.stringify(structuredData(page)).replace(/</g,'\\u003c')}</script>`,
  ].join('\n');
}

export function applyMetadata(html, page, verification) {
  const clean = html.replace(/^[ \t]*<title>[\s\S]*?<\/title>[ \t]*\r?\n?/gm,'')
    .replace(/^[ \t]*<meta\b[^>]*(?:name="(?:description|author|application-name|robots|twitter:[^"]*|google-site-verification|msvalidate\.01)"|property="[^"]+")[^>]*>[ \t]*\r?\n?/gm,'')
    .replace(/^[ \t]*<link\b[^>]*rel="(?:canonical|icon|shortcut icon|apple-touch-icon|manifest|sitemap)"[^>]*>[ \t]*\r?\n?/gm,'')
    .replace(/^[ \t]*<script type="application\/ld\+json">[\s\S]*?<\/script>[ \t]*\r?\n?/gm,'');
  return clean.replace(/(<meta name="theme-color"[^>]*>)/, `$1\n${renderHead(page,verification)}`);
}

export async function exportDiscovery({output, articlePaths = [], verification}) {
  const urls = [...pages.map(page=>page.path),...articlePaths];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(path=>`  <url><loc>${escapeHTML(absolute(path))}</loc></url>`).join('\n')}\n</urlset>\n`;
  await writeFile(resolve(output,'sitemap.xml'),sitemap);
  await writeFile(resolve(output,'robots.txt'),[
    '#    _______________________________________',
    '#   /  EVAN BARTKOWSKI // SECTOR INDEX     \\',
    '#  |   Welcome, crawler or curious human.   |',
    '#  |   Classified breadcrumb: /humans.txt   |',
    '#  |   Terminal tip: try typing `override`  |',
    '#   \\_______________________________________/',
    '#',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /blog/editor',
    '',
    `Sitemap: ${siteOrigin}/sitemap.xml`,
    '',
  ].join('\n'));
  await writeFile(resolve(output,'humans.txt'),[
    '        .     .       .  .   . .   .   . .    +  .',
    '  .       .     .   .    .     .   *     .    .      .',
    '     EVAN BARTKOWSKI  //  HUMAN DOSSIER (UNCLASSIFIED)',
    '  .      .       .       .       .      .     .    .',
    '',
    '/* TEAM */',
    'Engineer & Builder: Evan Bartkowski',
    'Location: Washington DC - Baltimore Area',
    'Role: Cybersecurity Operations Implementation Engineer @ CyberMaxx',
    'Graduate Studies: Georgia Tech MS Cybersecurity (Expected 2028)',
    'Alma Mater: UMBC BS Computer Science, AI/ML (2025)',
    '',
    '/* SECRETS & DEEP CUTS */',
    '- Press Ctrl/Cmd+K on any page and type: override',
    '- Try: coffee, matrix, sudo hire-me, whoami --real, rm -rf /',
    '- Enter the Konami Code for retro phosphor CRT mode',
    '- Follow the seven starlight signals to /observatory.html',
    '- Check the locked dev-build.locked file inside the CTF shell',
    '',
    '/* SITE */',
    'Stack: Vanilla ES Modules, WebGL2/Canvas2D, Three.js, Node.js, Firebase Hosting',
    'Strict CSP: script-src \'self\' (zero inline scripts)',
    '',
  ].join('\n'));
  if (!/^[a-f0-9]{32}$/.test(verification.indexNowKey)) throw new Error('Invalid public IndexNow ownership key');
  await writeFile(resolve(output,`${verification.indexNowKey}.txt`),verification.indexNowKey);
}

export async function readSearchConfig(root) {
  const config = JSON.parse(await readFile(resolve(root,'search.config.json'),'utf8'));
  if (config.origin !== siteOrigin) throw new Error('Search origin must match the Firebase production site');
  return config;
}
