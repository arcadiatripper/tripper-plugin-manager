// Metadata only. This fixture is never loaded as audio code.
using System.Reflection;
[assembly:AssemblyCompany("tripper")]
[assembly:AssemblyProduct("flipper")]
#if OLD
[assembly:AssemblyFileVersion("0.8.1.0")]
[assembly:AssemblyInformationalVersion("0.8.1")]
#elif NEWER
[assembly:AssemblyFileVersion("1.0.0.0")]
[assembly:AssemblyInformationalVersion("1.0.0")]
#endif
internal sealed class VersionFixture {}
