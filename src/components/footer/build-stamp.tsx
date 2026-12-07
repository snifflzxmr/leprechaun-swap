import { deploymentBuild, publicSourceRepo } from '@/lib/deployment'
import { sourceCommitUrl } from '@/lib/build-identity'

export async function BuildStamp() {
  const build = deploymentBuild()
  const source = await publicSourceRepo()
  const href = sourceCommitUrl(source, build.commit)
  const short = build.commit ? build.commit.slice(0, 7) : null
  const date = build.builtAt ? build.builtAt.slice(0, 10) : null
  const hash = short ? (
    href ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-[color-mix(in_oklab,currentColor_45%,transparent)] underline-offset-2 hover:decoration-current"
        aria-label={`Source commit ${short}`}
        title={build.commit ?? undefined}
      >
        {short}
      </a>
    ) : (
      <span title="Source link is omitted until the repository is confirmed public." aria-label={`Source commit ${short}`}>
        {short}
      </span>
    )
  ) : null

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-xs">
      {hash}
      {hash && date ? <span aria-hidden="true">·</span> : null}
      {date ? (
        <a
          href="/verify"
          className="underline decoration-[color-mix(in_oklab,currentColor_45%,transparent)] underline-offset-2 hover:decoration-current"
          title={build.builtAt ?? undefined}
          aria-label={`Source date ${date}. How to verify this build`}
        >
          {date}
        </a>
      ) : (
        <a href="/verify" className="underline decoration-[color-mix(in_oklab,currentColor_45%,transparent)] underline-offset-2 hover:decoration-current">
          Verify build
        </a>
      )}
    </span>
  )
}
