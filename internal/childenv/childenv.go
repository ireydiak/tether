// Package childenv builds the environment of every process Tether starts that talks to AWS.
package childenv

import (
	"cmp"
	"regexp"
	"slices"
	"strings"

	"github.com/ireydiak/tether/internal/emulator"
)

var (
	// fromShell matches anything of the developer's that could steer an AWS SDK or CDK to real AWS.
	fromShell = regexp.MustCompile(`^(AWS_|CDK_DEFAULT_)`)
	// shellName matches the names a POSIX shell can unset.
	shellName = regexp.MustCompile(`^\w+$`)
)

type variable struct{ name, value string }

// changes returns what to remove from and add to the parent environment.
func changes(parent []string) (unset []string, set []variable) {
	values := map[string]string{}
	for _, entry := range parent {
		name, value, _ := strings.Cut(entry, "=")
		values[name] = value
	}

	noProxy := "localhost," + emulator.Loopback + ",." + emulator.Hostname
	if inherited := cmp.Or(values["NO_PROXY"], values["no_proxy"]); inherited != "" {
		noProxy = inherited + "," + noProxy
	}
	set = []variable{
		{"AWS_CONFIG_FILE", "/dev/null"},
		{"AWS_SHARED_CREDENTIALS_FILE", "/dev/null"},
		{"AWS_ACCESS_KEY_ID", "test"},
		{"AWS_SECRET_ACCESS_KEY", "test"},
		{"AWS_REGION", emulator.Region},
		{"AWS_DEFAULT_REGION", emulator.Region},
		{"AWS_ENDPOINT_URL", emulator.Endpoint},
		{"AWS_ENDPOINT_URL_S3", emulator.S3Endpoint},
		{"AWS_EC2_METADATA_DISABLED", "true"},
		{"CDK_DEFAULT_ACCOUNT", emulator.Account},
		{"CDK_DEFAULT_REGION", emulator.Region},
		{"NO_PROXY", noProxy},
		{"no_proxy", noProxy},
	}

	for name := range values {
		replaced := slices.ContainsFunc(set, func(v variable) bool { return v.name == name })
		if fromShell.MatchString(name) && !replaced {
			unset = append(unset, name)
		}
	}
	slices.Sort(unset)
	return unset, set
}

// Environ returns the child environment, in the form of os.Environ.
func Environ(parent []string) []string {
	unset, set := changes(parent)
	environ := slices.DeleteFunc(slices.Clone(parent), func(entry string) bool {
		name, _, _ := strings.Cut(entry, "=")
		return slices.Contains(unset, name) ||
			slices.ContainsFunc(set, func(v variable) bool { return v.name == name })
	})
	for _, v := range set {
		environ = append(environ, v.name+"="+v.value)
	}
	return environ
}

// Shell returns the same changes as Environ, as POSIX shell commands.
func Shell(parent []string) string {
	unset, set := changes(parent)
	var script strings.Builder
	for _, name := range unset {
		if shellName.MatchString(name) {
			script.WriteString("unset " + name + "\n")
		}
	}
	for _, v := range set {
		script.WriteString("export " + v.name + "='" + strings.ReplaceAll(v.value, "'", `'\''`) + "'\n")
	}
	return script.String()
}
