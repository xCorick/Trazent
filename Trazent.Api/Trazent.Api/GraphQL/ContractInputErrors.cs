using System.Text.RegularExpressions;
using GraphQL.AspNet.Configuration;
using GraphQL.AspNet.Execution;
using GraphQL.AspNet.Execution.Contexts;
using GraphQL.AspNet.Execution.Exceptions;
using GraphQL.AspNet.Interfaces.Configuration;
using GraphQL.AspNet.Middleware;
using GraphQL.AspNet.Middleware.QueryExecution;
using GraphQL.AspNet.Schemas;
using Trazent.Infraestructure.Common.Constants;

namespace Trazent.Api.GraphQL;

/// <summary>
/// When a variable leaves out a required input field of a value type (an ID, an enum, a number or a boolean),
/// GraphQL.AspNet throws while resolving the variables and the client gets an HTTP 500. This turns that case into
/// the contract's BAD_USER_INPUT, naming the missing field. Any other exception is left as it was.
/// </summary>
public static class ContractInputErrors
{
    private static readonly Regex MissingField = new(
        @"Field '(?<field>[^']+)' was not supplied", RegexOptions.Compiled | RegexOptions.CultureInvariant);

    /// <summary>
    /// Puts the handler first in the query pipeline, so it wraps every default component, and then adds the
    /// defaults back in their usual order.
    /// </summary>
    public static ISchemaBuilder<GraphSchema> UseContractInputErrors(
        this ISchemaBuilder<GraphSchema> builder, SchemaOptions options)
    {
        builder.QueryExecutionPipeline.Clear();
        builder.QueryExecutionPipeline.AddMiddleware(HandleAsync, "Trazent: missing input field as BAD_USER_INPUT");
        new QueryExecutionPipelineHelper<GraphSchema>(builder.QueryExecutionPipeline).AddDefaultMiddlewareComponents(options);
        return builder;
    }

    private static async Task HandleAsync(
        QueryExecutionContext context,
        GraphMiddlewareInvocationDelegate<QueryExecutionContext> next,
        CancellationToken cancellationToken)
    {
        try
        {
            await next(context, cancellationToken);
        }
        catch (GraphExecutionException ex) when (MissingField.Match(ex.Message) is { Success: true } match)
        {
            context.Messages.Critical(
                $"The field '{match.Groups["field"].Value}' is required.", ErrorCodes.BadUserInput, ex.Origin);
            context.Result = new QueryExecutionResult(context.QueryRequest, context.Messages, null, context.Metrics);
        }
    }
}
