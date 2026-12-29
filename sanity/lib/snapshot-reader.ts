// The local snapshot contains published content only. Keep the original image
// references intact in the JSON backup; suppress images while Sanity's image
// CDN is unavailable so readers aren't presented with broken image links.
export type SnapshotKey =
  | "homePosts"
  | "siteSettings"
  | "news"
  | "features"
  | "post"
  | "related"
  | "search"
  | "sitemap";

type Reference = { _ref: string };
type SnapshotBlock = { _type?: string; [key: string]: unknown };
type SnapshotPost = {
  _id: string;
  title: string;
  slug: { current: string };
  categories?: { title: string; slug?: { current: string } }[] | null;
  mainImage?: unknown;
  body: SnapshotBlock[];
  publishedAt?: string | null;
  _createdAt?: string;
  _updatedAt?: string;
  [key: string]: unknown;
};
type SnapshotSettings = {
  heroPost?: Reference | null;
  featuredPosts?: Reference[] | null;
  [key: string]: unknown;
};
export type ContentSnapshot = {
  posts: SnapshotPost[];
  settings: SnapshotSettings | null;
};

function withoutRemoteImages(post: SnapshotPost): SnapshotPost {
  return {
    ...post,
    mainImage: null,
    body: (post.body ?? []).filter((block) => block._type !== "image"),
  };
}

function publishedTime(post: SnapshotPost): number {
  const time = Date.parse(post.publishedAt ?? "");
  return Number.isFinite(time) ? time : 0;
}

export function createSnapshotReader(snapshot: ContentSnapshot) {
  // Studio exported this array in descending publishedAt/_createdAt order.
  const posts = snapshot.posts.map(withoutRemoteImages);
  const byId = new Map(posts.map((post) => [post._id, post]));
  const bySlug = new Map(posts.map((post) => [post.slug.current, post]));

  function resolve(ref?: Reference | null) {
    return ref ? byId.get(ref._ref) ?? null : null;
  }

  return function read(key: SnapshotKey, slug?: string): unknown {
    switch (key) {
      case "homePosts":
        return posts.slice(0, 12);
      case "siteSettings":
        return snapshot.settings
          ? {
              ...snapshot.settings,
              heroPost: resolve(snapshot.settings.heroPost),
              featuredPosts: (snapshot.settings.featuredPosts ?? [])
                .map(resolve)
                .filter((post): post is SnapshotPost => post !== null),
            }
          : null;
      case "news":
        return posts.filter((p) => p.categories?.some((c) => c?.title === "News"));
      case "features":
        return posts.filter((p) => p.categories?.some((c) => c?.title === "Features"));
      case "post":
        return (slug ? bySlug.get(slug) : null) ?? null;
      case "related":
        return posts
          .filter((p) => p.slug.current !== slug)
          .sort((a, b) => publishedTime(b) - publishedTime(a))
          .slice(0, 3);
      case "search":
        return posts;
      case "sitemap":
        return posts.map(({ slug, publishedAt, _updatedAt }) => ({
          slug,
          publishedAt,
          _updatedAt,
        }));
    }
  };
}
