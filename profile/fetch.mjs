import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
const config = JSON.parse(await readFile(new URL('./config.json', import.meta.url),'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN not set; skipping GitHub fetch. The renderer uses an existing snapshot or labeled sample data.');
  process.exit(0);
}
const endpoint = 'https://api.github.com/graphql';
async function query(query, variables) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({query,variables}), signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`GitHub GraphQL returned HTTP ${response.status}`);
  const json = await response.json();
  if (json.errors?.length) throw new Error(json.errors.map(e=>e.message).join('; '));
  return json.data;
}
const to = new Date();
const from = new Date(to);
from.setUTCDate(from.getUTCDate()-364); from.setUTCHours(0,0,0,0);
const base = {login:config.username,from:from.toISOString(),to:to.toISOString()};
const {user} = await query(`query($login:String!, $from:DateTime!, $to:DateTime!) {
  user(login:$login) {
    login avatarUrl followers { totalCount }
    contributionsCollection(from:$from,to:$to) {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date weekday contributionCount contributionLevel } }
      }
    }
  }
}`,base);
if (!user) throw new Error('GitHub user not found');
const repositories = [];
let cursor = null;
do {
  const data = await query(`query($login:String!, $cursor:String) {
    user(login:$login) { repositories(first:100,after:$cursor,privacy:PUBLIC,ownerAffiliations:[OWNER]) {
      totalCount pageInfo { hasNextPage endCursor }
      nodes { name url description isFork isArchived stargazerCount primaryLanguage { name color }
        languages(first:100) { pageInfo {hasNextPage endCursor} edges {size node {name color}} }
      }
    } }
  }`,{login:config.username,cursor});
  const page = data.user.repositories;
  for (const repo of page.nodes) {
    let langPage = repo.languages;
    const languageEdges = [...(langPage?.edges ?? [])];
    while (langPage?.pageInfo.hasNextPage) {
      const result = await query(`query($owner:String!, $name:String!, $cursor:String) {
        repository(owner:$owner,name:$name) { languages(first:100,after:$cursor) {
          pageInfo {hasNextPage endCursor} edges {size node {name color}}
        } }
      }`,{owner:config.username,name:repo.name,cursor:langPage.pageInfo.endCursor});
      langPage = result.repository.languages;
      languageEdges.push(...langPage.edges);
    }
    repositories.push({...repo,languages:languageEdges});
  }
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);
const languageMap = new Map();
for (const repo of repositories.filter(r=>!r.isFork)) {
  for (const {size,node} of repo.languages) {
    const entry = languageMap.get(node.name) ?? {name:node.name,color:node.color,size:0};
    entry.size += size; languageMap.set(node.name,entry);
  }
}
const { contributionCalendar: calendar, totalCommitContributions: commits,
  totalPullRequestContributions: prs, totalIssueContributions: issues } = user.contributionsCollection;
const output = {
  source:'github', username:user.login, period:{from:base.from.slice(0,10),to:base.to.slice(0,10)},
  avatarUrl:user.avatarUrl,
  stats:{commits,prs,issues,stars:repositories.reduce((n,r)=>n+r.stargazerCount,0),repos:repositories.length,followers:user.followers.totalCount},
  calendar, languages:[...languageMap.values()].sort((a,b)=>b.size-a.size||a.name.localeCompare(b.name)),
  repositories
};
const folder = new URL('./data/',import.meta.url);
await mkdir(folder,{recursive:true});
await writeFile(new URL('./data/github.json.tmp',import.meta.url),JSON.stringify(output,null,2)+'\n');
await rename(new URL('./data/github.json.tmp',import.meta.url),new URL('./data/github.json',import.meta.url));
console.log(`Fetched ${repositories.length} public repositories and GitHub contribution snapshot.`);
