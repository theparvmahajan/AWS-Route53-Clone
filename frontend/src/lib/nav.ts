// Sidebar structure; every link except Hosted zones is a "Coming soon" placeholder page.
export const NAV: { title?: string; items: [label: string, href: string][] }[] = [
  { items: [['Dashboard', '/dashboard'], ['Hosted zones', '/hosted-zones'], ['Health checks', '/health-checks']] },
  { title: 'IP-based routing', items: [['CIDR collections', '/cidr-collections']] },
  { title: 'Traffic flow', items: [['Traffic policies', '/traffic-policies'], ['Policy records', '/policy-records']] },
  { title: 'Domains', items: [['Registered domains', '/registered-domains'], ['Pending requests', '/pending-requests']] },
  { title: 'Resolver', items: [['VPCs', '/resolver'], ['Inbound endpoints', '/inbound-endpoints'], ['Outbound endpoints', '/outbound-endpoints'], ['Rules', '/resolver-rules'], ['Query logging', '/query-logging']] },
  { title: 'DNS Firewall', items: [['Rule groups', '/rule-groups'], ['Domain lists', '/domain-lists']] },
  { title: 'Application Recovery Controller', items: [['Getting started', '/getting-started']] },
  { title: 'Profiles', items: [['Profiles', '/profiles']] },
];
