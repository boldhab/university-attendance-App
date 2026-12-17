# Administrator web application

ATT-09 introduces the administrator web application. The Android administrator stays available until ATT-15 delivers feature parity. See the [architecture](../docs/architecture/ARCHITECTURE.md).

The dashboard uses the provisional ATT-08 policy shared with Android. Use date, department, course, period and section filters to select attendance opportunities. Historical gaps display an incomplete-data notice. The web server imports the policy from the sibling Functions source, so the build needs both packages in the repository checkout.
