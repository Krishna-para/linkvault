/**
 * Starter collections for the Explore page, so it isn't empty on a fresh install.
 * Safe to run again: collections that already exist are left alone.
 *   npm run seed:explore
 * Page details (images, video length, difficulty…) are filled in by the background job
 * the next time the server starts.
 */
const db = require('./index');
const { normalizeUrl } = require('../utils/normalizeUrl');
const { detectFromUrl } = require('../services/linkTypes');
const { setLinkTags } = require('../services/tags');

const COLLECTIONS = [
  {
    slug: 'dsa-placement-roadmap', name: 'DSA roadmap for placements', emoji: '🧩', color: 'violet',
    description: 'The sheets and practice sites most students use to get ready for coding rounds, easiest first.',
    links: [
      ['https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2', "Striver's A2Z DSA sheet", ['dsa', 'sheet']],
      ['https://neetcode.io/roadmap', 'NeetCode roadmap', ['dsa', 'roadmap']],
      ['https://leetcode.com/studyplan/top-interview-150/', 'LeetCode: Top Interview 150', ['dsa', 'leetcode']],
      ['https://leetcode.com/problems/two-sum/', 'Two Sum', ['dsa', 'arrays']],
      ['https://leetcode.com/problems/binary-search/', 'Binary Search', ['dsa', 'binary-search']],
      ['https://visualgo.net/en', 'VisuAlgo: see algorithms animated', ['dsa', 'visual']],
      ['https://cp-algorithms.com/', 'CP-Algorithms', ['dsa', 'competitive-programming']],
    ],
  },
  {
    slug: 'system-design-basics', name: 'System design basics', emoji: '🏗️', color: 'sky',
    description: 'Start here for system design interviews: core ideas, common designs and good diagrams.',
    links: [
      ['https://github.com/donnemartin/system-design-primer', 'The System Design Primer', ['system-design']],
      ['https://github.com/karanpratapsingh/system-design', 'System Design course by Karan Pratap Singh', ['system-design']],
      ['https://roadmap.sh/system-design', 'System design roadmap', ['system-design', 'roadmap']],
      ['https://github.com/ByteByteGoHq/system-design-101', 'System Design 101 (ByteByteGo)', ['system-design', 'visual']],
    ],
  },
  {
    slug: 'full-stack-web-dev', name: 'Web dev: zero to full stack', emoji: '🌐', color: 'teal',
    description: 'HTML and JavaScript basics up to React, Node, Express and PostgreSQL, all free.',
    links: [
      ['https://developer.mozilla.org/en-US/docs/Learn', 'MDN: Learn web development', ['web', 'html', 'css']],
      ['https://javascript.info/', 'The Modern JavaScript Tutorial', ['javascript']],
      ['https://react.dev/learn', 'React: Quick start', ['react', 'frontend']],
      ['https://expressjs.com/en/starter/installing.html', 'Express: Getting started', ['node', 'backend']],
      ['https://www.postgresql.org/docs/current/tutorial.html', 'PostgreSQL tutorial', ['sql', 'database']],
      ['https://learngitbranching.js.org/', 'Learn Git Branching', ['git']],
      ['https://roadmap.sh/backend', 'Backend developer roadmap', ['backend', 'roadmap']],
      ['https://www.theodinproject.com/', 'The Odin Project', ['web', 'course']],
    ],
  },
  {
    slug: 'placement-prep-kit', name: 'Placement prep: resume, OA and interviews', emoji: '💼', color: 'orange',
    description: 'Everything around the coding: resume, online assessments, behavioural rounds and negotiation.',
    links: [
      ['https://www.techinterviewhandbook.org/', 'Tech Interview Handbook', ['interview']],
      ['https://www.techinterviewhandbook.org/resume/', 'Resume guide for software engineers', ['resume']],
      ['https://www.techinterviewhandbook.org/behavioral-interview/', 'Behavioural interview guide', ['interview', 'hr']],
      ['https://github.com/jwasham/coding-interview-university', 'Coding Interview University', ['interview', 'roadmap']],
    ],
  },
  {
    slug: 'cs-fundamentals-core', name: 'CS fundamentals: OS, DBMS, networks', emoji: '📚', color: 'amber',
    description: 'The core subjects asked in interviews, from free books and courses.',
    links: [
      ['https://pages.cs.wisc.edu/~remzi/OSTEP/', 'Operating Systems: Three Easy Pieces (free book)', ['os']],
      ['https://cs50.harvard.edu/x/', "CS50: Harvard's intro to computer science", ['course', 'basics']],
      ['https://missing.csail.mit.edu/', 'The Missing Semester of Your CS Education', ['tools', 'linux']],
      ['https://www.geeksforgeeks.org/dbms/', 'DBMS tutorial', ['dbms']],
      ['https://www.geeksforgeeks.org/computer-network-tutorials/', 'Computer networks tutorial', ['networks']],
    ],
  },
];

async function seedExplore() {
  const { rows: [owner] } = await db.query(
    // no password, so nobody can log in as this account
    `INSERT INTO users (name, email, password_hash) VALUES ('LinkVault', 'picks@linkvault.local', NULL)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
  );

  let created = 0;
  for (const c of COLLECTIONS) {
    const exists = await db.query('SELECT 1 FROM folders WHERE slug = $1', [c.slug]);
    if (exists.rowCount) continue;
    await db.withTransaction(async (client) => {
      const { rows: [folder] } = await client.query(
        `INSERT INTO folders (user_id, name, emoji, color, description, slug, is_public, is_listed, listed_at)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE, NOW()) RETURNING id`,
        [owner.id, c.name, c.emoji, c.color, c.description, c.slug],
      );
      for (const [i, [url, title, tags]] of c.links.entries()) {
        const { kind, meta } = detectFromUrl(url);
        const { rows: [link] } = await client.query(
          `INSERT INTO links (user_id, folder_id, url, normalized_url, title, kind, meta, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW() + make_interval(secs => $8))
           ON CONFLICT DO NOTHING RETURNING id`,
          [owner.id, folder.id, url, normalizeUrl(url), title, kind, JSON.stringify(meta), i],
        );
        if (link) await setLinkTags(client, owner.id, link.id, tags);
      }
    });
    created += 1;
  }
  return created;
}

if (require.main === module) {
  seedExplore()
    .then((n) => { console.log(`✅ Explore: added ${n} starter collection(s)`); process.exit(0); })
    .catch((err) => { console.error(err); process.exit(1); });
}

module.exports = { seedExplore, COLLECTIONS };
