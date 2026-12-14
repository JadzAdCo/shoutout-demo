// FLOQR frontend on Azure Static Web Apps (s3.4.026). Runbook: docs/AZURE-MIGRATION.md.
// Deploy:  az group create -n rg-floqr-web -l eastus2
//          az deployment group create -g rg-floqr-web -f infra/azure/static-web-app.bicep -p name=floqr-web
// Content is uploaded by .github/workflows/azure-static-web-apps.yml with the app's deployment token
// (no repository link here, so Azure never needs access to GitHub).

@description('Static Web App name (lowercase letters, numbers, hyphens).')
param name string = 'floqr-web'

@description('Region for staging environments and metadata. Static content is served from Azure\'s global edge.')
@allowed([
  'eastus2'
  'centralus'
  'westus2'
  'westeurope'
  'eastasia'
])
param location string = 'eastus2'

@description('Standard: production SLA, 10 preview environments, custom domains with free certificates, 500 MB per environment.')
@allowed([
  'Standard'
  'Free'
])
param sku string = 'Standard'

@description('Optional custom domain to attach after its DNS CNAME points at the default host (e.g. www.floqr.app). Leave empty at first.')
param customDomain string = ''

resource site 'Microsoft.Web/staticSites@2023-01-01' = {
  name: name
  location: location
  sku: {
    name: sku
    tier: sku
  }
  properties: {
    stagingEnvironmentPolicy: 'Enabled'
    allowConfigFileUpdates: true
    enterpriseGradeCdnStatus: 'Disabled'
  }
  tags: {
    app: 'floqr'
    component: 'frontend'
  }
}

resource domain 'Microsoft.Web/staticSites/customDomains@2023-01-01' = if (!empty(customDomain)) {
  parent: site
  name: empty(customDomain) ? 'unused.invalid' : customDomain
  properties: {
    validationMethod: 'cname-delegation'
  }
}

output defaultHostname string = site.properties.defaultHostname
output siteName string = site.name
