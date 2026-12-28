# Trims GitHub's answer to what the templates show.
def release:
  map(select(.isDraft | not))
  | (map(select(.isPrerelease | not)) + .)[0]
  | if . == null then null else {
      url,
      date: .publishedAt[:10],
      label: (
        ([.tagName | scan("[0-9]+(?:\\.[0-9]+)+.*")][0]) as $version
        | if $version then (if .isPrerelease then "Prerelease " else "Version " end) + $version
          elif .isPrerelease then "Nightly builds"
          else "Released" end)
    } end;

[ .data.user.repositories.nodes[]
  | select(.name != "mmmeon" and .name != "mmmeon.github.io" and .defaultBranchRef)
  | .name as $repo
  | .defaultBranchRef.target.history as $history
  | {
      name, description, url,
      home: (if (.homepageUrl // "") | startswith("https://") then .homepageUrl else .url end),
      licence: .licenseInfo.spdxId,
      issues: .issues.totalCount,
      languages: [.languages.nodes[].name],
      release: (.releases.nodes | release),
      commits: $history.totalCount,
      changed: $history.nodes[0].committedDate[:10],
      # Only what a visitor would notice: no merges, chores, CI, tests or docs.
      changes: [ $history.nodes[]
        | (.message | split("\n")[0]) as $subject
        | select($subject | test("^(Merge |(chore|ci|tests?|docs|build|style|refactor)\\b)") | not)
        | {repo: $repo, text: $subject, time: .committedDate, date: .committedDate[:10], url} ][:5]
    }
]
| {
    repos: .,
    changes: (map(.changes[]) | sort_by(.time) | reverse | .[:20])
  }
