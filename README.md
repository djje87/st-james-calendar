# St James school calendar

The picker creates a single Apple Calendar subscription URL for any combination of the school's published groups. All four year-group tags on an event count as whole school. Untagged events also count as whole school. Staff-tagged events are omitted. The groups match the school's own categories.

## Deploy

1. Put the contents of this archive in a new GitHub repository with a main branch. A public repository supports GitHub Pages on GitHub Free. The repository and published calendars contain public school event data.
2. In repository Settings → Pages, choose GitHub Actions as the source.
3. In Actions → School calendar, select Run workflow. Open the Pages URL from the deployment once it succeeds.
4. On your phone, pick your groups and tap Subscribe in Apple Calendar. You can also copy the URL and add a subscription manually.

The workflow fetches the school page twice a day and publishes all 31 possible feeds. Apple Calendar refreshes subscribed calendars on its own schedule. To change groups later, subscribe to the new selection and remove the old subscription. If the fetch or parser fails, the workflow stops before deployment, leaving the previous feeds available.

To generate feeds locally with Node.js 24 or later, run node sync.mjs. Serve the public directory over HTTPS for phone subscriptions. School times use Europe/London. The feed keeps roughly four months of past events plus all future events the school publishes.
