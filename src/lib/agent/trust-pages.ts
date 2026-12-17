import { AppConfig, officialChannels } from '@/config'

export const aboutMarkdown = `# About Leprechaun Swap

Leprechaun Swap is a public web interface for exchanging native crypto assets across blockchains. It does not require wrapped assets, a centralized exchange account, or custody by this website.

## Self-Custody

Connected-wallet transactions are signed locally by the user. Memoless swaps let a user send funds from a self-custody wallet to a time-limited deposit address. Leprechaun Swap does not hold private keys, sign transactions for users, or custody funds.

## Open Integrations

- Developer resources: ${AppConfig.baseUrl}/developers
- Agent guidance: ${AppConfig.baseUrl}/AGENTS.md
- Source code: https://github.com/snifflzxmr/leprechaun-swap
- Contact and support: ${AppConfig.baseUrl}/contact
`

export const contactMarkdown = `# Contact Leprechaun Swap

## Support

- Email: ${AppConfig.supportEmail}
- GitHub issues: https://github.com/snifflzxmr/leprechaun-swap/issues
- Developer resources: ${AppConfig.baseUrl}/developers

## Community

${officialChannels.map(channel => `- ${channel.name}: [${channel.text}](${channel.href})`).join('\n')}

## Security Warning

Never send anyone your seed phrase, private key, wallet backup, or signing credentials. Legitimate support will never ask for them. Do not include wallet secrets, private account data, or confidential credentials in support messages.
`
