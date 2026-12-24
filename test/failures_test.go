package test

import (
	"os"
	"path/filepath"
	"regexp"
	"testing"
)

// smallFixture is one of the fixtures that share the dependencies in testdata/package.json.
func smallFixture(t *testing.T, name string) string {
	t.Helper()
	if _, err := os.Stat(filepath.Join("testdata", "node_modules")); err != nil {
		install(t, "testdata")
	}
	return filepath.Join("testdata", name)
}

func failsMatching(t *testing.T, got result, patterns ...string) {
	t.Helper()
	if got.status == 0 {
		t.Error("exited 0")
	}
	for _, pattern := range patterns {
		if !regexp.MustCompile(pattern).MatchString(got.stderr) {
			t.Errorf("stderr does not match %q:\n%s", pattern, got.stderr)
		}
	}
}

func TestStartOutsideACDKAppSaysSoBeforeStartingFloci(t *testing.T) {
	ownTether(t)
	failsMatching(t, tether(t, t.TempDir(), nil, "start"), `not a CDK app.*cdk\.json`)
	if containerExists(t) {
		t.Error("Floci was started")
	}
}

func TestStartShowsCDKsOwnErrorsInFull(t *testing.T) {
	ownTether(t)
	got := tether(t, smallFixture(t, "synth-failure"), nil, "start")
	failsMatching(t, got,
		`Error: the stack cannot be built: no table name was configured`,
		`at buildStack .*app\.cjs`)
}

func TestStartNamesAResourceFlociDoesNotSupport(t *testing.T) {
	ownTether(t)
	got := tether(t, smallFixture(t, "unsupported-resource"), nil, "start")
	failsMatching(t, got, `Dashboard`, `AWS::QuickSight::Dashboard`)
}
